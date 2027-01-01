import { accent, C, darker, Glow, lighter, lit, metal, primary, pulse, type Paint } from '../kit/paint';
import { rng } from '../kit/rng';
import { Motion, type Sculpt, type V2, type V3 } from '../kit/sculpt';

/** Pieces for the island arena and for defending the town. */

/** Little versions of weapons, standing on their grips. Used by racks and piles. */
const WEAPONS: ((s: Sculpt) => void)[] = [
  (s) => { s.box(0, 0, 0, 0.05, 0.24, 0.05, 0x5a3b2a, { bevel: 0.01 }); s.box(0, 0.24, 0, 0.3, 0.05, 0.06, metal(C.brass), { bevel: 0.015 }); s.slab(0, 0.28, 0, [[-0.05, 0], [0.05, 0], [0.04, 0.72], [0, 0.86], [-0.04, 0.72]], 0.03, metal(C.steel, 0.85), { bevel: 0.012 }); },
  (s) => { s.cyl(0, 0, 0, 0.026, 0.026, 1.15, C.woodDark, { seg: 7 }); for (const k of [-1, 1]) s.slab(0, 0.93, 0, ([[0.02, 0.05], [0.12, 0.09], [0.24, 0.2], [0.29, 0], [0.24, -0.2], [0.12, -0.09], [0.02, -0.05]] as V2[]).map(([x, y]) => [x * k, y]), 0.045, metal(C.steel, 0.8), { bevel: 0.016 }); },
  (s) => { s.cyl(0, 0, 0, 0.022, 0.022, 1.7, C.wood, { seg: 7 }); s.slab(0, 1.68, 0, [[-0.02, 0], [-0.075, 0.1], [0, 0.36], [0.075, 0.1], [0.02, 0]], 0.03, metal(C.steel, 0.85), { bevel: 0.012 }); s.cyl(0, 1.58, 0, 0.034, 0.034, 0.1, C.red, { seg: 7 }); },
  (s) => { s.cyl(0, 0, 0, 0.027, 0.027, 1.0, C.woodDark, { seg: 7 }); s.box(0, 0.88, 0, 0.42, 0.24, 0.22, metal(0x7b8798, 0.8), { bevel: 0.04 }); },
  (s) => { s.cyl(0, 0, 0, 0.022, 0.022, 1.4, metal(C.gold), { seg: 7 }); for (const x of [-0.13, 0, 0.13]) s.cyl(x, 1.42, 0, 0.022, 0.005, x ? 0.24 : 0.34, metal(C.gold), { seg: 6 }); s.box(0, 1.38, 0, 0.32, 0.05, 0.05, metal(C.gold), { bevel: 0.015 }); },
];
function shield(s: Sculpt, c: Paint, r = 0.36) {
  s.at(0, 0, 0, () => { s.cyl(0, -0.03, 0, r, r * 0.94, 0.07, C.woodDark, { seg: 18, bevel: 0.02 }); s.cyl(0, 0.02, 0, r * 0.86, r * 0.8, 0.05, c, { seg: 18, bevel: 0.015 }); s.ball(0, 0.07, 0, [r * 0.28, r * 0.18, r * 0.28], metal(C.gold), { seg: 10 }); }, { rx: Math.PI / 2 });
}

/** Two large weapons crossed behind a shield, for on a wall. */
export function crossed(s: Sculpt, which: number, color: Paint) {
  for (const k of [-1, 1]) s.at(0, 0, 0, () => s.at(0, -0.62, 0, () => WEAPONS[which](s)), { rz: k * 0.8, s: 2 });
  s.at(0, 0, 0.14, () => shield(s, color, 0.72));
}

export function weaponRack(s: Sculpt) {
  for (const x of [-1.05, 1.05]) { s.box(x, 0, 0, 0.12, 1.25, 0.12, C.woodDark, { bevel: 0.03 }); s.box(x, 0, 0, 0.16, 0.12, 0.75, C.woodDark, { bevel: 0.03 }); }
  s.box(0, 1.05, 0, 2.3, 0.1, 0.1, C.wood, { bevel: 0.025 }); s.box(0, 0.28, 0.12, 2.2, 0.08, 0.24, C.wood, { bevel: 0.025 });
  [0, 1, 2, 3, 4].forEach((k, i) => s.at(-0.8 + i * 0.4, 0.34, 0.14, () => WEAPONS[k](s), { rx: -0.12, s: 0.86 }));
}

/** A stone step with weapons on it, a trophy of crossed axes above them, and a banner that shows from far away. Its back is to the wall. */
export function armoury(s: Sculpt, v: number) {
  const color = [C.red, C.teal, C.purple, C.yellow][v % 4];
  s.at(0, 0, 0, () => {
    s.box(0, 0, 0, 3.4, 0.22, 1.5, C.stone, { bevel: 0.05 });
    s.box(0, 0.22, -0.22, 2.9, 0.34, 0.9, C.stone, { bevel: 0.05 });
    s.box(0, 0.56, -0.5, 2.6, 1.7, 0.16, C.woodDark, { bevel: 0.04 });
    for (const x of [-1.38, 1.38]) { s.box(x, 0.56, -0.5, 0.24, 2.1, 0.26, C.wood, { bevel: 0.05 }); s.ball(x, 2.78, -0.5, 0.19, metal(C.gold), { seg: 10 }); }
    // For the taking.
    [0, 1, 2, 3, 4, 0].forEach((k, i) => s.at(-1.05 + i * 0.42, 0.56, 0, () => WEAPONS[k](s), { rx: -0.2, s: 0.95 }));
    s.at(0, 2.05, -0.36, () => { for (const k of [-1, 1]) s.at(0, 0, 0, () => s.at(0, -0.8, 0, () => WEAPONS[1](s)), { rz: k * 0.85, s: 1.5 }); s.at(0, 0, 0.1, () => shield(s, color, 0.52)); });
    s.cyl(0, 0.56, -0.68, 0.07, 0.05, 5.6, C.woodDark, { seg: 8 });
    s.ball(0, 6.22, -0.68, 0.17, metal(C.gold), { seg: 10 });
    s.box(0, 5.86, -0.6, 2, 0.09, 0.09, metal(C.gold), { bevel: 0.02 });
    s.moving(Motion.flag, [0, 5.86, -0.6], () => s.cloth(4, 6, (u, t) => [(u - 0.5) * 1.8, 5.84 - t * (2.5 - Math.abs(u - 0.5) * 1.1), -0.56], color, { back: darker(color, 0.2) }));
  }, { s: 1.45 });
}

/** Weapons lying in a heap on the grass, for people to grab. Four different heaps. */
export function weaponPile(s: Sculpt, v: number) {
  const r = rng(v * 13 + 2), n = s.mid ? 7 : 4;
  s.cyl(0, 0, 0, 0.75, 0.62, 0.05, C.dirt, { seg: 16, bevel: 0.02 });
  for (let i = 0; i < n; i++) { const a = r() * 7; s.at(Math.sin(a) * 0.32, 0.06 + i * 0.035, Math.cos(a) * 0.32, () => s.at(0, 0, 0, () => s.at(0, -0.5, 0, () => WEAPONS[(i + v) % 5](s)), { rz: Math.PI / 2 - 0.1 - r() * 0.12 }), { ry: a * 2.3 }); }
  s.at(0.1, 0.05, 0, () => WEAPONS[v % 5](s), { rz: 0.14, rx: 0.1 });
  s.at(-0.45, 0.32, 0.35, () => shield(s, [C.red, C.teal, C.purple, C.yellow][v % 4]), { rx: -0.6, ry: -0.5 });
}

/** The colours of a care package, by what is in it. They match the glow of finds. */
export const EPIC = 0xb45cf0, LEGENDARY = 0xffb020;

/** The boards and posts that a care package has whether it is shut or not. Its sides go into the ground a little, for slopes. */
function crateSides(s: Sculpt, trim: Paint) {
  for (const k of [0, 1, 2, 3]) s.at(0, 0, 0, () => {
    s.box(0, -0.3, 0.56, 1.16, 1.24, 0.08, C.woodLight, { bevel: 0.02 });
    s.box(0, 0, 0.6, 1.24, 0.14, 0.09, C.wood, { bevel: 0.03 });
    s.box(0, 0.8, 0.6, 1.24, 0.14, 0.09, trim, { bevel: 0.03 });
    s.box(0.57, -0.3, 0.57, 0.19, 1.24, 0.19, trim, { bevel: 0.03 });
  }, { ry: (k * Math.PI) / 2 });
}

/** A care package, shut. It sits on y = 0. */
export const supplyCrate = (color: number) => (s: Sculpt) => {
  crateSides(s, metal(color, 0.6));
  s.box(0, 0.94, 0, 1.32, 0.12, 1.32, metal(color, 0.6), { bevel: 0.04 });
  s.box(0, 1.03, 0, 1.06, 0.06, 1.06, C.woodLight, { bevel: 0.02 });
  for (const k of [0, 1, 2, 3]) s.at(0, 0.45, 0, () => s.at(0, 0, 0.6, () => s.cyl(0, 0, 0, 0.23, 0.23, 0.04, pulse(color), { seg: 14 }), { rx: Math.PI / 2 }), { ry: (k * Math.PI) / 2 });
};

/** The same once somebody has been at it: nothing in it but shadow and a little straw, its colours gone, and the lid on the ground beside it. */
export function emptyCrate(s: Sculpt) {
  const dull = darker(C.wood, 0.35);
  crateSides(s, dull);
  s.box(0, 0.05, 0, 1.06, 0.05, 1.06, 0x1d1712, { bevel: 0.005 });
  // Boards on the inside, dark, so that it is a hole from every side.
  for (const k of [0, 1, 2, 3]) s.at(0, 0, 0, () => s.box(0, 0.08, 0.5, 1.02, 0.8, 0.03, 0x2b211a, { bevel: 0.005, shade: [0.4, 1] }), { ry: (k * Math.PI) / 2 });
  if (s.mid) for (let i = 0; i < 9; i++) s.at(Math.sin(i * 2.4) * 0.3, 0.12, Math.cos(i * 2.4) * 0.3, () => s.box(0, 0, 0, 0.34, 0.02, 0.025, 0xb39a5c, { bevel: 0.004 }), { ry: i * 1.9, rz: 0.1 });
  s.at(0.9, 0.5, 0.12, () => { s.box(0, -0.06, 0, 1.3, 0.12, 1.3, dull, { bevel: 0.04 }); s.box(0, 0.04, 0, 1.06, 0.06, 1.06, C.woodLight, { bevel: 0.02 }); }, { rz: -1.12, ry: 0.12 });
}

/** What a care package comes down under. y = 0 is the lid that its lines are tied to. */
export const crateChute = (color: number) => (s: Sculpt) => {
  const n = 8;
  s.moving(Motion.bob, [0, 0, 0], () => {
    for (let i = 0; i < n; i++) s.cloth(4, 5, (u, v) => { const a = ((i + u) / n) * Math.PI * 2, q = Math.sin(v * 1.45), sag = Math.sin(u * Math.PI) * 0.09 * v; return [Math.sin(a) * 2.2 * q, 5.2 - (1 - Math.cos(v * 1.45)) * 1.7 + sag, Math.cos(a) * 2.2 * q]; }, i % 2 ? C.white : color, { back: i % 2 ? 0xd9d4c6 : darker(color, 0.15) });
    if (s.mid) for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; s.tube([[Math.sin(a) * 2.18, 3.71, Math.cos(a) * 2.18], [Math.sign(Math.sin(a + 0.1)) * 0.6, 0.02, Math.sign(Math.cos(a + 0.1)) * 0.6]], 0.014, C.cream, { seg: 4 }); }
  });
};

/** Where people arrive when a beam brings them. */
export function beamPad(s: Sculpt) {
  const glow = pulse(0x7fe8ff);
  s.lathe(0, 0, 0, [[1.75, 0], [1.65, 0.16], [1.5, 0.2], [0, 0.2]], C.stone, { seg: 26 });
  s.lathe(0, 0.2, 0, [[1.18, 0], [1.2, 0.03], [1.36, 0.03], [1.38, 0]], glow, { seg: 26 });
  s.lathe(0, 0.2, 0, [[0.5, 0], [0.52, 0.03], [0.62, 0.03], [0.64, 0]], glow, { seg: 20 });
  for (let i = 0; i < 6; i++) s.at(0, 0.2, 0, () => { s.at(0, 0.012, 0.9, () => s.box(0, 0, 0, 0.09, 0.025, 0.42, glow, { bevel: 0.01 })); if (i % 2 === 0) { s.box(0, -0.2, 1.72, 0.34, 1.05, 0.3, C.stoneLight, { bevel: 0.05, taper: 0.75 }); s.ball(0, 1.0, 1.72, 0.13, glow, { seg: 10 }); } }, { ry: (i / 6) * Math.PI * 2 });
}

/** The beam itself: a tall shaft of light. Show it for a moment, or shrink it away by its scale. */
export function lightBeam(s: Sculpt) {
  const n = 10;
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, l = 14 + ((i * 7) % 5) * 4; s.cyl(Math.sin(a) * 1.0, 0, Math.cos(a) * 1.0, 0.075, 0.012, l, lit(i % 2 ? 0x9ff0ff : 0xe6fcff, Glow.always), { seg: 5 }); }
  s.cyl(0, 0, 0, 0.8, 0.55, 40, lit(0xd8f8ff, Glow.always), { seg: 18, bevel: 0.01 });
  s.moving(Motion.spinY, [0, 0, 0], () => { for (let j = 0; j < 2; j++) s.tube(Array.from({ length: 26 }, (_, i): V3 => { const a = i * 0.7 + j * Math.PI; return [Math.sin(a) * 1.02, i * 0.62, Math.cos(a) * 1.02]; }), [0.06, 0.05, 0.03, 0.006], lit(0xffe9a0, Glow.always), { seg: 5, smooth: 70 }); });
}

/** Winner's statue: a golden figure on a plinth. */
export function championStatue(s: Sculpt) {
  const gold = metal(C.gold, 0.85);
  s.box(0, 0, 0, 2.2, 0.3, 2.2, C.stone, { bevel: 0.06 }); s.box(0, 0.3, 0, 1.6, 1.3, 1.6, C.stoneLight, { bevel: 0.06, taper: 0.92 }); s.box(0, 1.6, 0, 1.75, 0.2, 1.75, C.stone, { bevel: 0.05 });
  if (s.mid) { s.box(0, 0.75, 0.77, 0.95, 0.42, 0.06, metal(C.brass), { bevel: 0.02 }); s.box(0, 0.88, 0.8, 0.7, 0.04, 0.03, darker(C.brass, 0.4), { bevel: 0.005 }); s.box(0, 0.98, 0.8, 0.5, 0.04, 0.03, darker(C.brass, 0.4), { bevel: 0.005 }); }
  s.at(0, 1.8, 0, () => {
    // The town's round-headed people, in gold, mid-cheer.
    for (const k of [-1, 1]) { s.tube([[k * 0.13, 0.85, 0], [k * 0.19, 0.45, 0.05], [k * 0.2, 0.08, 0]], [0.13, 0.11, 0.09], gold, { seg: 9 }); s.ball(k * 0.2, 0.08, 0.07, [0.11, 0.08, 0.19], gold, { seg: 9 }); }
    s.lathe(0, 0.75, 0, [[0.2, 0], [0.26, 0.05], [0.24, 0.4], [0.27, 0.62], [0.12, 0.78], [0, 0.8]], gold, { seg: 14, flat: 0.75, smooth: true });
    s.ball(0, 1.95, 0, [0.38, 0.41, 0.36], gold, { seg: 18, pow: 2.3 });
    s.ball(0, 1.9, 0.36, 0.05, gold, { seg: 7 });
    if (s.mid) for (const k of [-1, 1]) s.ball(k * 0.13, 1.97, 0.345, [0.035, 0.055, 0.025], darker(C.gold, 0.55), { seg: 7 });
    s.tube([[-0.27, 1.38, 0], [-0.5, 1.65, 0.02], [-0.52, 2.1, 0.04]], [0.09, 0.08, 0.07], gold, { seg: 8 }); s.ball(-0.52, 2.2, 0.04, 0.1, gold, { seg: 9 });
    s.tube([[0.27, 1.38, 0], [0.47, 1.12, 0.06], [0.3, 0.92, 0.12]], [0.09, 0.08, 0.07], gold, { seg: 8 });
    s.at(-0.52, 2.1, 0.04, () => WEAPONS[0](s), { s: 1.15, rz: 0.12 });
    s.lathe(0, 2.26, 0, [[0.2, 0], [0.24, 0.01], [0.25, 0.1], [0.2, 0.1]], gold, { seg: 14 });
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; s.cyl(Math.sin(a) * 0.23, 2.34, Math.cos(a) * 0.23, 0.05, 0.006, 0.16, gold, { seg: 6 }); }
  });
  s.grounded(0.6);
}

/** Wooden seats for the crowd, facing +z. Three rows. */
export function grandstand(s: Sculpt) {
  for (let i = 0; i < 3; i++) {
    s.box(0, 0, 0.9 - i * 1.05, 7.8, 0.35 + i * 0.55, 1.05, i % 2 ? darker(C.wood, 0.1) : C.wood, { bevel: 0.03, shade: [0.75, 1] });
    s.box(0, 0.35 + i * 0.55, 0.7 - i * 1.05, 7.7, 0.32, 0.45, accent(), { bevel: 0.04 });
  }
  for (const x of [-3.8, 3.8]) for (const z of [-1.75, 1.35]) s.box(x, 0, z, 0.16, z < 0 ? 4.3 : 3.8, 0.16, C.woodDark, { bevel: 0.03 });
  const n = s.mid ? 10 : 1;
  for (let i = 0; i < n; i++) s.at(-4.1 + (8.2 * (i + 0.5)) / n, 4.1, -0.2, () => s.box(0, 0, 0, 8.2 / n + 0.01, 0.08, 3.9, i % 2 ? C.white : primary(), { bevel: 0.015 }), { rx: 0.14 });
  if (s.mid) for (let i = 0; i < 10; i++) s.cyl(-4.1 + 0.82 * (i + 0.5), 3.62, 1.72, 0.41, 0.41, 0.06, i % 2 ? C.white : primary(), { seg: 10 });
  s.grounded(0.7);
}

/** Catapult for the town's defenders. */
export function catapult(s: Sculpt) {
  for (const x of [-0.75, 0.75]) { s.box(x, 0.38, 0, 0.22, 0.24, 3.1, C.wood, { bevel: 0.04 }); for (const z of [-1.1, 1.1]) s.moving(Motion.roll, [x, 0.42, z], () => s.at(x * 1.26, 0.42, z, () => { s.cyl(0, -0.08, 0, 0.42, 0.42, 0.16, C.woodDark, { seg: 16, bevel: 0.03 }); s.cyl(0, -0.11, 0, 0.12, 0.12, 0.22, metal(C.steelDark), { seg: 9 }); }, { rz: Math.PI / 2 })); s.tube([[x, 0.55, 0.9], [x, 1.85, 0.1], [x, 0.55, -0.9]], 0.1, C.wood, { seg: 6 }); }
  for (const z of [-1.4, 1.35]) s.box(0, 0.4, z, 1.7, 0.2, 0.22, C.wood, { bevel: 0.04 });
  s.at(0, 1.8, 0.1, () => s.cyl(0, -0.95, 0, 0.12, 0.12, 1.9, C.woodDark, { seg: 9 }), { rz: Math.PI / 2 });
  s.at(0, 0.75, -0.2, () => { s.box(0, -0.2, 0, 0.18, 2.8, 0.18, C.woodLight, { bevel: 0.04 }); s.lathe(0, 2.5, 0.12, [[0.1, 0], [0.38, 0.12], [0.46, 0.3], [0.38, 0.28], [0, 0.14]], C.woodDark, { seg: 14 }); s.blob(0, 2.82, 0.12, 0.3, C.stoneDark, { facet: true, seed: 3 }); }, { rx: -0.95 });
  if (s.mid) for (let i = 0; i < 4; i++) s.blob(1.6 + (i % 2) * 0.45, 0.24 + (i > 1 ? 0.0 : 0), -0.6 + Math.floor(i / 2) * 0.5, 0.27, i % 2 ? C.stone : C.stoneDark, { facet: true, seed: i });
}

/** Sharpened logs that slow a beast down. */
export function barricade(s: Sculpt) {
  s.at(0, 0.55, 0, () => s.cyl(0, -1.4, 0, 0.14, 0.14, 2.8, C.bark, { seg: 9 }), { rz: Math.PI / 2 });
  for (let i = 0; i < 6; i++) s.at(-1.15 + i * 0.46, 0.5, 0, () => { s.cyl(0, -0.75, 0, 0.1, 0.09, 1.6, C.woodLight, { seg: 8 }); s.cyl(0, 0.84, 0, 0.09, 0.005, 0.32, lighter(C.woodLight, 0.25), { seg: 8 }); }, { rx: i % 2 ? 0.8 : -0.8 });
}
