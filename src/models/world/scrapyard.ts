import { C, darker, lighter, metal, mix, primary } from '../kit/paint';
import { TILE } from '../fine/tiles';
import { rng } from '../kit/rng';
import type { Sculpt, V3 } from '../kit/sculpt';
import { barrel } from './houses';

/** The scrapyard: its fence and gate, the kennel of a very big dog, and what is piled up inside. */

const RUST = 0xa85a35, OLD_BLUE = 0x6d93a3, OLD_CREAM = 0xd9cba8, RUBBER = 0x343a42;
const TIN = [0x8fa3a8, 0x9bb0ad, RUST, OLD_BLUE, 0xb5a27c];

/** A tyre lying flat. */
function tyre(s: Sculpt, x: number, y: number, z: number, r = 0.43, h = 0.24, c = RUBBER) {
  s.lathe(x, y, z, [[r * 0.52, h * 0.15], [r * 0.8, 0], [r, h * 0.22], [r, h * 0.78], [r * 0.8, h], [r * 0.52, h * 0.85], [r * 0.52, h * 0.15]], c, { seg: 16 });
  if (s.fine) for (let i = 0; i < 10; i++) s.at(x, y, z, () => s.box(0, h * 0.3, r, r * 0.16, h * 0.4, 0.03, darker(c, 0.35), { bevel: 0.006 }), { ry: (i / 10) * Math.PI * 2 });
}

export function tyreStack(s: Sculpt, v: number) {
  const r = rng(v + 11);
  for (let i = 0; i < 5; i++) tyre(s, (r() - 0.5) * 0.12, i * 0.235, (r() - 0.5) * 0.12, 0.43, 0.24, i % 2 ? RUBBER : lighter(RUBBER, 0.07));
}

/** A car that has been here for years: no wheels, no glass, one door gone, and up on blocks. */
export function wreckedCar(s: Sculpt, v: number) {
  const body = primary(), L = 3.3, w = 1.55;
  for (const x of [-0.5, 0.5]) for (const z of [-1.1, 1.1]) s.box(x, 0, z, 0.36, 0.26, 0.4, C.stone, { bevel: 0.03 });
  s.at(0, 0.24, 0, () => {
    s.box(0, 0, 0, w, 0.5, L, body, { bevel: 0.14, shade: [0.72, 1] });
    // Empty wheel arches.
    for (const x of [-1, 1]) for (const z of [-1.05, 1.05]) s.at(x * (w / 2 - 0.05), 0.12, z, () => s.at(0, 0, 0, () => s.cyl(0, -0.08, 0, 0.32, 0.32, 0.16, C.ink, { seg: 12 }), { rz: Math.PI / 2 }));
    // The inside shows where the windows were.
    s.box(0, 0.48, -0.25, w - 0.26, 0.42, 1.55, C.ink, { bevel: 0.1, taper: [0.88, 0.78] });
    for (const x of [-1, 1]) for (const z of [-1, 1]) s.tube([[x * 0.68, 0.46, -0.25 + z * 0.9], [x * 0.56, 0.98, -0.25 + z * 0.56]], 0.055, body, { seg: 6 });
    s.box(0, 0.95, -0.25, 1.24, 0.1, 1.28, body, { bevel: 0.045 });
    // The bonnet has been left open.
    s.at(0, 0.5, 0.72, () => s.box(0, 0, 0.44, 1.32, 0.06, 0.88, v ? RUST : body, { bevel: 0.03 }), { rx: -0.5 });
    if (!s.mid) return;
    s.box(0, 0.46, 1.1, 0.8, 0.14, 0.6, metal(C.steelDark, 0.4), { bevel: 0.04 });
    for (const x of [-0.52, 0.52]) s.at(x, 0.32, L / 2 - 0.02, () => s.cyl(0, 0, 0, 0.13, 0.12, 0.06, x < 0 ? OLD_CREAM : C.ink, { seg: 10 }), { rx: Math.PI / 2 });
    s.at(0.05, 0.1, L / 2 + 0.04, () => s.box(0, 0, 0, w - 0.1, 0.12, 0.1, metal(C.steel, 0.4), { bevel: 0.04 }), { rz: -0.12 });
    // Rust, in patches that stand a hair proud of the paint.
    for (const [x, y, z, a, b] of [[1, 0.12, -0.35, 0.5, 0.2], [1, 0.3, 0.6, 0.26, 0.16], [-1, 0.1, 0.35, 0.6, 0.18], [-1, 0.28, -0.7, 0.3, 0.17]]) s.box(x * (w / 2), y, z, 0.03, b, a, RUST, { bevel: 0.012 });
    s.box(0.25, 1.045, -0.4, 0.5, 0.02, 0.42, RUST, { bevel: 0.008 });
  });
}

/** Corrugated iron on a rail, patched together. It faces outwards. */
export function scrapFence(s: Sculpt, v: number) {
  const r = rng(v * 13 + 5);
  for (const x of [-0.94, 0.94]) s.box(x, 0, -0.08, 0.11, 1.95, 0.11, C.woodDark, { bevel: 0.02 });
  for (const y of [0.45, 1.45]) s.box(0, y, -0.06, 2, 0.1, 0.06, C.wood, { bevel: 0.015 });
  let x = -1;
  for (const w of v % 2 ? [0.9, 1.1] : [1.2, 0.8]) {
    const c = r.pick(TIN), h = 1.72 + r() * 0.26, at = x + w / 2;
    s.at(at, 0.03, 0, () => {
      s.box(0, 0, 0, w, h, 0.035, metal(c, 0.18), { bevel: 0.01, shade: [0.78, 1] });
      const ribs = s.fine ? Math.round(w / 0.13) : s.mid ? Math.round(w / 0.26) : 0;
      for (let i = 0; i < ribs; i++) s.box(-w / 2 + ((i + 0.5) * w) / ribs, 0.01, 0.02, (w / ribs) * 0.5, h - 0.02, 0.05, metal(lighter(c, 0.1), 0.18), { bevel: 0.016, shade: [0.78, 1] });
    }, { rz: (r() - 0.5) * 0.05 });
    x += w;
  }
  if (s.mid && v === 2) s.at(0.35, 0.75, 0.06, () => s.box(0, 0, 0, 0.55, 0.4, 0.03, C.woodLight, { bevel: 0.01 }), { rz: 0.12 });
}

/** A paw print, for whoever can't read. Made in the plane of the sign. */
function paw(s: Sculpt, x: number, y: number, z: number, k: number, c: number) {
  s.ball(x, y - 0.05 * k, z, [0.12 * k, 0.1 * k, 0.03], c, { seg: 10 });
  for (const [dx, dy] of [[-0.14, 0.07], [-0.05, 0.14], [0.05, 0.14], [0.14, 0.07]]) s.ball(x + dx * k, y + dy * k, z, [0.042 * k, 0.055 * k, 0.03], c, { seg: 8 });
}

/** Two posts of old barrels and a sign across the top, with one half of the gate hanging open. */
export function yardGate(s: Sculpt) {
  for (const x of [-1.95, 1.95]) {
    s.box(x, 0, 0, 0.26, 3.5, 0.26, C.woodDark, { bevel: 0.04 });
    if (s.mid) tyre(s, x, 0, 0, 0.42, 0.22);
    s.ball(x, 3.58, 0, 0.17, metal(RUST, 0.3), { seg: 10 });
  }
  s.box(0, 2.72, 0, 4.1, 0.14, 0.16, C.woodDark, { bevel: 0.03 });
  s.at(0, 2.82, 0.04, () => {
    s.box(0, 0, 0, 3.2, 0.72, 0.1, OLD_CREAM, { bevel: 0.03 });
    if (!s.mid) return;
    s.box(0, 0.04, 0.055, 3.06, 0.64, 0.02, RUST, { bevel: 0.01 });
    s.box(0, 0.09, 0.07, 2.94, 0.54, 0.02, OLD_CREAM, { bevel: 0.01 });
    // A dog's bone between two paws.
    for (const x of [-1.05, 1.05]) paw(s, x, 0.35, 0.09, 1.25, C.ink);
    s.box(0, 0.36, 0.09, 0.8, 0.13, 0.05, C.white, { centre: true, bevel: 0.03 });
    for (const x of [-0.42, 0.42]) for (const y of [0.28, 0.44]) s.ball(x, y, 0.09, [0.11, 0.11, 0.045], C.white, { seg: 9 });
  }, { rz: -0.035 });
  for (const [side, open] of [[-1, 1.25], [1, 1.05]]) s.at(side * 1.82, 0, 0, () => {
    const w = 1.7, x = (-side * w) / 2;
    for (const y of [0.2, 1.6]) s.box(x, y, 0, w, 0.1, 0.07, C.steelDark, { bevel: 0.02 });
    for (const k of [0.03, w - 0.03]) s.box(-side * k, 0.2, 0, 0.09, 1.5, 0.08, C.steelDark, { bevel: 0.02 });
    if (s.mid) for (let i = 1; i < 6; i++) s.box((-side * w * i) / 6, 0.25, 0, 0.045, 1.38, 0.045, C.steelDark, { bevel: 0.01 });
  }, { ry: side * open });
}

/** A kennel for a dog as big as a van, with the roof patched in tin. The door is 1.8 m wide and 2 m high. */
export function dogHouse(s: Sculpt) {
  const w = 3, d = 2.9, h = 2.3, top = 3.5;
  const plank = 0xb8402f;
  for (const x of [-1, 1]) s.box(x * (w / 2 - 0.06), 0, -0.1, 0.12, h, d, plank, { bevel: 0.02, shade: [0.8, 1] });
  s.box(0, 0, -0.1 - d / 2 + 0.06, w, h, 0.12, plank, { bevel: 0.02 });
  s.box(0, 0.01, -0.1, w - 0.2, 0.08, d - 0.1, C.woodDark);
  // It is dark in there.
  s.box(0, 0.05, -0.55, w - 0.3, h - 0.1, d - 1, C.ink);
  const front = d / 2 - 0.16;
  for (const x of [-1, 1]) s.box(x * 1.2, 0, front, 0.6, h, 0.12, plank, { bevel: 0.02, shade: [0.8, 1] });
  s.slab(0, 0, front, [[-0.9, 2], [0.9, 2], [w / 2, h], [0, top], [-w / 2, h]], 0.12, plank, { bevel: 0.02 });
  s.slab(0, 0, -0.1 - d / 2 + 0.06, [[-w / 2, h], [w / 2, h], [0, top]], 0.12, plank, { bevel: 0.02 });
  const slope = Math.atan2(top - h, w / 2), long = Math.hypot(top - h, w / 2) + 0.42;
  for (const x of [-1, 1]) s.at(0, top + 0.05, -0.05, () => {
    s.box((x * long) / 2, -0.04, 0, long, 0.1, d + 0.5, C.woodDark, { bevel: 0.03 });
    if (!s.mid) return;
    for (let i = 0; i < 5; i++) s.box((x * long * (i + 0.5)) / 5, 0.05, 0, long / 5 - 0.03, 0.035, d + 0.54, i === 3 && x > 0 ? metal(RUST, 0.2) : mix(C.woodDark, C.wood, (i % 2) * 0.35), { bevel: 0.012 });
  }, { rz: -x * slope });
  if (!s.mid) return;
  // White trim round the door, a bone over it, and a bowl to drown in.
  for (const x of [-1, 1]) s.box(x * 0.93, 0, front + 0.07, 0.11, 2, 0.06, C.white, { bevel: 0.02 });
  s.box(0, 1.96, front + 0.07, 1.98, 0.11, 0.06, C.white, { bevel: 0.02 });
  s.box(0, 2.56, front + 0.09, 0.62, 0.13, 0.06, C.white, { centre: true, bevel: 0.03 });
  for (const x of [-0.33, 0.33]) for (const y of [2.49, 2.63]) s.ball(x, y, front + 0.09, [0.1, 0.1, 0.05], C.white, { seg: 8 });
}

/** A mountain of things that people threw away. */
export function scrapHeap(s: Sculpt) {
  const r = rng(77);
  // The mass of it, in rust and dust.
  s.blob(0, 0.35, 0, [2.75, 1.25, 1.75], mix(RUST, C.dirt, 0.6), { seed: 3, lumps: 0.24, facet: true, shade: [0.62, 1] });
  s.blob(-0.5, 1.2, -0.1, [1.6, 0.95, 1.1], mix(C.steelDark, C.dirt, 0.45), { seed: 8, lumps: 0.26, facet: true, shade: [0.7, 1] });
  // A bathtub with feet, about to slide off.
  s.at(1.25, 1.05, 0.75, () => {
    s.lathe(0, 0, 0, [[0, 0], [0.3, 0], [0.4, 0.14], [0.44, 0.46], [0.5, 0.5], [0.42, 0.5], [0.34, 0.16], [0, 0.1]], C.white, { seg: 18 });
    if (s.mid) for (const [x, z] of [[-0.24, -0.2], [0.24, -0.2], [-0.24, 0.2], [0.24, 0.2]]) s.ball(x, -0.04, z, 0.07, metal(C.brass, 0.6), { seg: 6 });
  }, { rx: 0.5, rz: -0.35, s: [1.75, 1.1, 1] });
  // An old television.
  s.at(-1.15, 1.35, 0.85, () => {
    s.box(0, 0, 0, 0.95, 0.72, 0.6, C.wood, { bevel: 0.05 });
    s.box(-0.1, 0.1, 0.29, 0.62, 0.5, 0.05, { c: 0x4a5a5c, shine: 0.6 }, { bevel: 0.05 });
    if (!s.mid) return;
    for (const y of [0.42, 0.26]) s.at(0.35, y, 0.3, () => s.cyl(0, 0, 0, 0.055, 0.05, 0.05, C.ink, { seg: 8 }), { rx: Math.PI / 2 });
    for (const x of [-1, 1]) s.tube([[0, 0.7, 0], [x * 0.32, 1.12, 0]], 0.014, metal(C.steel), { seg: 5 });
  }, { rx: 0.22, rz: 0.16, ry: 0.15 });
  // A washing machine.
  s.at(0.15, 1.5, 0.35, () => {
    s.box(0, 0, 0, 0.74, 0.86, 0.68, OLD_CREAM, { bevel: 0.05 });
    s.at(0, 0.4, 0.34, () => { s.cyl(0, 0, 0, 0.25, 0.25, 0.05, metal(C.steel, 0.5), { seg: 16 }); s.cyl(0, 0.03, 0, 0.18, 0.18, 0.04, { c: C.ink, shine: 0.5 }, { seg: 16 }); }, { rx: Math.PI / 2 });
  }, { rx: 0.12, rz: -0.2 });
  // Gears, pipes, a wheel, a fridge door, a teapot nobody has claimed.
  const gear = (at: V3, size: number, c: number, turn: { rx?: number; ry?: number; rz?: number }) => s.at(...at, () => {
    s.cyl(0, -0.06, 0, size, size, 0.12, metal(c, 0.5), { seg: 14 });
    s.cyl(0, -0.08, 0, size * 0.3, size * 0.3, 0.16, C.ink, { seg: 10 });
    if (s.mid) for (let i = 0; i < 9; i++) s.at(0, 0, 0, () => s.box(0, -0.055, size, size * 0.32, 0.11, size * 0.34, metal(c, 0.5), { bevel: 0.015 }), { ry: (i / 9) * Math.PI * 2 });
  }, turn);
  gear([-2.05, 0.7, 0.95], 0.5, C.brass, { rx: 1.1, rz: 0.2 });
  gear([2.15, 0.62, -0.2], 0.42, RUST, { rx: 0.9, ry: 1.1 });
  gear([-0.95, 2.2, -0.35], 0.34, C.steel, { rx: 1.3, ry: -0.3 });
  s.tube([[0.7, 1.2, -0.3], [1.1, 2.1, -0.4], [1.75, 2.2, -0.3]], 0.1, metal(C.copper, 0.6), { seg: 9, smooth: 10 });
  s.tube([[-1.9, 0.5, -0.5], [-2.3, 1.35, -0.6]], 0.08, metal(C.steelDark, 0.4), { seg: 8 });
  s.at(2.05, 0.1, 1.15, () => tyre(s, 0, 0, 0, 0.45, 0.24), { rx: 0.55 });
  s.at(-0.2, 0.5, 1.6, () => s.box(0, 0, 0, 0.8, 1.15, 0.09, OLD_BLUE, { bevel: 0.04 }), { rx: -0.75, rz: 0.3 });
  s.at(-0.35, 2.05, 0.15, () => barrel(s, 0, 0, 0, 0.8), { rz: 1.2, rx: 0.2 });
  if (!s.mid) return;
  s.at(0.55, 2.35, 0.3, () => {
    s.ball(0, 0.13, 0, [0.17, 0.14, 0.17], C.teal, { seg: 12 });
    s.ball(0, 0.28, 0, 0.035, C.teal, { seg: 6 });
    s.tube([[0.14, 0.1, 0], [0.24, 0.16, 0], [0.29, 0.25, 0]], [0.035, 0.022], C.teal, { seg: 6, smooth: 6 });
    s.tube([[-0.14, 0.2, 0], [-0.26, 0.18, 0], [-0.15, 0.06, 0]], 0.016, C.teal, { seg: 5, smooth: 6 });
  }, { rz: 0.25 });
  // Small change: cans and bits of tin all over it.
  for (let i = 0; i < (s.fine ? 26 : 10); i++) {
    const a = r() * Math.PI * 2, k = 0.72 + r() * 0.3;
    s.at(Math.sin(a) * 2.65 * k, 0.12 + (1 - k) * 1.6, Math.cos(a) * 1.7 * k, () => (i % 2 ? s.cyl(0, 0, 0, 0.07, 0.07, 0.17, metal(r.pick([C.red, C.steel, C.green, C.brass]), 0.6), { seg: 8 }) : s.box(0, 0, 0, 0.26, 0.05, 0.2, metal(r.pick(TIN), 0.3), { bevel: 0.012 })), { rx: r() * 3, rz: r() * 3 });
  }
}

/** The floor of the yard: packed dirt where the grass gave up, with ruts, oil, and a bald ring where the chain drags. */
export function yardGround(s: Sculpt) {
  const r = rng(41), W = 25.8, D = 29.6, dirt = 0xb79a6c;
  s.of(TILE.soil, () => s.box(0, -0.12, 0, W, 0.125, D, dirt, { bevel: 0.01 }));
  // Patches of other dirt, each a little higher than the last so that they don't flicker.
  const patch = (x: number, z: number, a: number, b: number, c: number, up: number, turn = 0) => s.at(x, 0.004 + up * 0.004, z, () => s.of(TILE.soil, () => s.lathe(0, 0, 0, [[a, 0], [0, 0.0005]], c, { seg: 18 })), { ry: turn, s: [1, 1, b / a] });
  patch(0, 1.6, 6.4, 6.6, 0xc6ab7e, 0);
  patch(0, 12, 9.5, 2.6, 0xc6ab7e, 1);
  for (let i = 0; i < 9; i++) patch((r() - 0.5) * 21, (r() - 0.5) * 24, 1 + r() * 1.8, 0.7 + r() * 1.2, r.pick([0xa88a5e, 0xc0a474, 0xa08058]), 2 + (i % 3), r() * 3);
  // The post that the dog is chained to.
  s.cyl(1.5, 0, -3.4, 0.09, 0.075, 0.46, metal(C.steelDark), { seg: 8 });
  if (!s.mid) return;
  for (const [x, z, k] of [[-9.2, 4.6, 0.8], [9.2, -0.8, 0.9], [3.4, 9.6, 0.5], [-4, -13, 0.7]]) patch(x, z, k, k * 0.7, 0x5e5347, 6, x);
  // Where cars were once towed in.
  for (const x of [-0.85, 0.85]) for (let i = 0; i < 12; i++) s.of(TILE.soil, () => s.box(x + Math.sin(i * 0.5) * 0.12, 0.012, 14 - i * 0.62, 0.3, 0.014, 0.66, 0x9c7f55, { bevel: 0.004 }));
}
