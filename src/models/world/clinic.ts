import { C, darker, Glow, lighter, lit, metal } from '../kit/paint';
import type { Sculpt, V2 } from '../kit/sculpt';
import { bush, lantern, ROOF, TRIM, window } from './parts';

/** The clinic and what belongs to it. Its sign is a heart with a plaster on it. */

const LINEN = 0xf3f1ea, MINT = 0x8fd0c0, PLASTER = 0xe9b58c, CANVAS = 0xe2d2a4, STRAW = 0xd9b679;

/** A sticking plaster lying flat, `l` long, with its middle at the origin. */
export function plaster(s: Sculpt, l: number, paint = PLASTER) {
  const w = l * 0.27, h = l * 0.05;
  s.box(0, 0, 0, l, h, w, paint, { bevel: Math.min(h * 0.45, 0.05) });
  s.box(0, h * 0.7, 0, w * 1.05, h * 0.7, w * 0.98, lighter(paint, 0.45), { bevel: h * 0.2 });
  if (s.fine) for (const x of [-0.42, -0.34, -0.26, 0.26, 0.34, 0.42]) for (const z of [-0.22, 0.22]) s.box(x * l, h * 0.9, z * w, l * 0.02, h * 0.25, l * 0.02, darker(paint, 0.25), { bevel: 0.001 });
}

const HEART: V2[] = Array.from({ length: 22 }, (_, i) => {
  const a = (i / 22) * Math.PI * 2;
  return [0.0305 * 16 * Math.sin(a) ** 3, 0.0305 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))];
});
/** A heart about a metre wide, facing +z, with a plaster across it. */
function heart(s: Sculpt) {
  s.slab(0, 0, 0, HEART, 0.16, lit(C.coral, Glow.lamp), { bevel: 0.03 });
  s.at(0.02, 0.06, 0.15, () => plaster(s, 0.62), { rx: Math.PI / 2, ry: 0.5 });
}

/** A bed with its foot at the origin and its head towards -z. */
function bed(s: Sculpt, blanket: number) {
  s.both(() => { for (const z of [-0.12, -1.8]) s.box(0.4, 0, z, 0.09, z > -1 ? 0.5 : 0.78, 0.09, C.woodLight, { bevel: 0.02 }); });
  s.box(0, 0.17, -0.96, 0.9, 0.12, 1.8, C.wood, { bevel: 0.03 });
  s.box(0, 0.56, -1.83, 0.86, 0.2, 0.07, C.woodLight, { bevel: 0.03 });
  s.box(0, 0.27, -0.96, 0.86, 0.15, 1.74, LINEN, { bevel: 0.05 });
  // The blanket is folded back over the foot, so that nobody lies in it.
  s.box(0, 0.29, -0.36, 0.9, 0.145, 0.42, blanket, { bevel: 0.05 });
  if (s.mid) s.box(0, 0.3, -0.53, 0.905, 0.14, 0.1, lighter(blanket, 0.45), { bevel: 0.03 });
  s.box(0, 0.38, -1.56, 0.62, 0.12, 0.36, C.white, { bevel: 0.05 });
}

/** A bench with pots and bottles, facing +z. Whoever works at it stands behind it. */
function bench(s: Sculpt, seed: number) {
  s.box(0, 0, 0, 1.9, 0.76, 0.6, C.white, { bevel: 0.03, shade: [0.85, 1] });
  if (s.mid) for (let i = 0; i < 3; i++) s.box(-0.6 + i * 0.6, 0.08, 0.29, 0.5, 0.58, 0.04, MINT, { bevel: 0.015 });
  s.box(0, 0.76, 0, 2.02, 0.07, 0.72, C.woodLight, { bevel: 0.02 });
  for (const x of [-0.45, 0.45]) s.at(x, 0.83, -0.12, () => {
    // A bowl of something that is good for you.
    s.lathe(0, 0, 0, [[0, 0], [0.08, 0], [0.15, 0.08], [0.17, 0.15], [0.145, 0.15], [0.12, 0.09], [0, 0.09]], C.stone, { seg: 14 });
    s.cyl(0, 0.09, 0, 0.12, 0.13, 0.03, { c: (x > 0) === seed > 0 ? 0x9ad24f : 0x7ad0e0, glow: Glow.lamp }, { seg: 12, bevel: 0.004 });
  });
  if (!s.mid) return;
  [0x5fb0c8, 0xd9693b, 0x9ad24f, 0x8a5bb5, C.yellow].forEach((c, i) => {
    const x = -0.82 + i * 0.41, h = 0.13 + ((i * 7 + seed) % 3) * 0.04;
    s.cyl(x, 0.83, 0.22, 0.062, 0.055, h, { c, shine: 0.7 }, { seg: 9 });
    s.cyl(x, 0.83 + h, 0.22, 0.026, 0.026, 0.05, { c, shine: 0.7 }, { seg: 7 });
    s.cyl(x, 0.87 + h, 0.22, 0.032, 0.028, 0.035, C.woodDark, { seg: 7 });
  });
}

/**
 * A long white house with an open front, so that people going by, and cameras, see who is in the beds. The roof has had an
 * accident of its own: two big plasters keep it together.
 */
export function clinic(s: Sculpt) {
  const w = 12.8, floor = 0.2, back = -2.8, post = w / 2 - 0.15;
  // It goes on into the ground, because the one on the beach stands where the grass ends and the sand slopes down.
  s.box(0, -0.35, 0, w + 0.3, floor + 0.35, 5.9, C.stoneLight, { bevel: 0.05 });
  if (s.mid) for (let i = 0; i < 13; i++) for (let j = 0; j < 6; j++) if ((i + j) % 2) s.box(-w / 2 + 0.49 + i * 0.985, floor - 0.005, back + 0.55 + j * 0.95, 0.95, 0.02, 0.91, i % 3 ? 0xbfe0d6 : 0xb2d6cb, { bevel: 0.005 });
  // Back wall, and half walls at the sides.
  s.box(0, floor, back, w, 2.95, 0.3, C.white, { bevel: 0.04, shade: [0.86, 1] });
  s.box(0, floor, back + 0.02, w + 0.1, 0.9, 0.36, MINT, { bevel: 0.04 });
  for (const x of [-1, 1]) { s.box(x * (w / 2 - 0.12), floor, back + 1.6, 0.24, 1.15, 3, C.white, { bevel: 0.04, shade: [0.86, 1] }); s.box(x * (w / 2 - 0.12), floor + 1.12, back + 1.6, 0.34, 0.1, 3.1, TRIM, { bevel: 0.02 }); }
  // The roof rises to the front and rests on the outer posts alone, so that nothing hides the beds.
  for (const x of [-1, 1]) {
    s.box(x * post, floor, 2.3, 0.26, 3.3, 0.26, TRIM, { bevel: 0.04 });
    s.box(x * post, 3.0, -0.25, 0.2, 0.22, 5, TRIM, { bevel: 0.03 });
    if (s.mid) lantern(s, x * post, 2.75, 2.5);
  }
  s.box(0, 3.45, 2.3, w + 0.2, 0.3, 0.3, TRIM, { bevel: 0.05 });
  s.at(0, 3.05, back - 0.32, () => {
    s.box(0, 0, 2.95, w + 0.8, 0.16, 5.9, ROOF, { bevel: 0.05 });
    if (s.mid) for (let i = 0; i < 10; i++) s.box(0, 0.12, 0.3 + i * 0.585, w + 0.86, 0.08, 0.52, ROOF, { bevel: 0.03, taper: [1, 0.8] });
    // Where something fell on it once.
    for (const [ry, y] of [[0.62, 0.17], [-0.62, 0.32]]) s.at(3.5, y, 3, () => plaster(s, 4), { ry });
  }, { rx: -Math.atan2(0.62, 5.3) });
  // The sign, over the middle of the front.
  s.box(0, 3.7, 2.35, 2.1, 0.24, 0.24, TRIM, { bevel: 0.04 });
  s.box(0, 3.9, 2.35, 1.9, 1.5, 0.16, C.white, { bevel: 0.07 });
  s.at(0, 4.66, 2.48, () => heart(s), { s: 1.25 });

  // Five beds along the back wall, with a window and a small cupboard between them.
  const blankets = [0x5f9fb8, C.coral, 0x6bb79a, C.yellow, 0x8c7fc0];
  for (let i = 0; i < 5; i++) s.at((i - 2) * 2.3, floor, -0.78, () => bed(s, blankets[i]));
  for (let i = 0; i < 4; i++) s.at((i - 1.5) * 2.3, floor, back + 0.15, () => {
    window(s, 0, 1.75, 0, 0.95, 0.95, { sill: false });
    s.box(0, 0, 0.26, 0.62, 0.62, 0.46, C.woodLight, { bevel: 0.03 });
    if (!s.mid) return;
    s.box(0, 0.62, 0.26, 0.7, 0.05, 0.52, C.white, { bevel: 0.015 });
    if (i % 2) { s.cyl(0, 0.67, 0.26, 0.08, 0.1, 0.17, C.teal, { seg: 9 }); for (const a of [0, 2, 4]) s.ball(Math.sin(a) * 0.08, 0.98, 0.26 + Math.cos(a) * 0.08, 0.07, [C.red, C.yellow, C.pink][a / 2], { seg: 7 }); s.blob(0, 0.9, 0.26, 0.11, C.leaf, { detail: 1, seed: i }); }
    else for (const x of [-0.12, 0.12]) { s.at(x, 0.72, 0.26, () => s.cyl(0, -0.06, 0, 0.055, 0.055, 0.12, C.white, { seg: 10 }), { rx: Math.PI / 2 }); s.cyl(x, 0.67, 0.42, 0.05, 0.045, 0.12, { c: x > 0 ? 0x9ad24f : 0xd9693b, shine: 0.7 }, { seg: 8 }); }
  });
  for (const x of [-1, 1]) s.at(x * 4.95, floor, 2.05, () => bench(s, x));
  if (!s.mid) return s.grounded();
  // Curtains on a rail above every other gap.
  for (const x of [-3.45, 3.45]) s.at(x, floor, -1.6, () => { s.box(0, 2.35, 0, 0.05, 0.05, 2.1, metal(C.steel), { bevel: 0.01 }); for (let i = 0; i < 4; i++) s.box(0, 0.75, -0.9 + i * 0.13, 0.08, 1.6, 0.11, i % 2 ? MINT : lighter(MINT, 0.3), { bevel: 0.03 }); });
  // Spare stretchers against the wall by the door.
  s.at(-post + 0.32, floor, -0.2, () => { for (const k of [0, 1]) s.at(k * 0.13, 0, 0, () => { for (const z of [-0.26, 0.26]) s.cyl(0, 0, z, 0.026, 0.026, 2.1, C.woodLight, { seg: 6 }); s.box(0, 0.25, 0, 0.05, 1.6, 0.5, k ? CANVAS : MINT, { bevel: 0.015 }); }); }, { rz: -0.07 });
  bush(s, -6.5, 0, 2.6, 0.32, 2);
  bush(s, 6.5, 0, 2.6, 0.32, 5);
  s.grounded();
}

/** Round paving with two rings in it, and a heart in the middle. */
export function clinicCourt(s: Sculpt) {
  s.cyl(0, -0.06, 0, 6, 6, 0.08, C.stoneLight, { seg: 48, bevel: 0.01 });
  s.cyl(0, 0.02, 0, 5.5, 5.5, 0.008, MINT, { seg: 48, bevel: 0.001 });
  s.cyl(0, 0.028, 0, 4.9, 4.9, 0.008, C.stoneLight, { seg: 48, bevel: 0.001 });
  s.cyl(0, 0.036, 0, 2.75, 2.75, 0.008, 0xbfe0d6, { seg: 36, bevel: 0.001 });
  s.at(0, 0.036, 0.25, () => s.slab(0, 0, 0, HEART, 0.012, lit(C.coral, Glow.lamp), { bevel: 0.001 }), { rx: -Math.PI / 2, s: 3.4 });
}

/** Two poles and a canvas, along z. It stands on four little feet. */
export function stretcher(s: Sculpt) {
  s.both(() => {
    s.at(0.27, 0.085, 0, () => s.cyl(0, -1.36, 0, 0.024, 0.024, 2.72, C.woodLight, { seg: 8 }), { rx: Math.PI / 2 });
    for (const z of [-0.78, 0.78]) s.box(0.27, 0, z, 0.05, 0.08, 0.05, C.woodDark, { bevel: 0.01 });
    if (s.mid) for (const z of [-1.28, 1.28]) s.at(0.27, 0.085, z, () => s.cyl(0, -0.1, 0, 0.032, 0.032, 0.2, C.teal, { seg: 8 }), { rx: Math.PI / 2 });
  });
  s.box(0, 0.055, 0, 0.56, 0.035, 1.86, CANVAS, { bevel: 0.012 });
  if (s.mid) for (const z of [-0.9, 0.9]) s.box(0, 0.05, z, 0.58, 0.05, 0.07, MINT, { bevel: 0.012 });
  s.box(0, 0.08, -0.72, 0.4, 0.06, 0.26, C.white, { bevel: 0.025 });
}

/** A straw dummy on a mat, with its head towards -z, that has been bandaged more often than it can remember. */
export function practiceMat(s: Sculpt) {
  s.box(0, 0, 0, 1, 0.07, 2.05, MINT, { bevel: 0.03 });
  if (s.mid) for (const x of [-0.42, 0.42]) s.box(x, 0.01, 0, 0.07, 0.07, 1.96, C.white, { bevel: 0.015 });
  s.ball(0, 0.22, -0.15, [0.22, 0.16, 0.34], STRAW, { pow: 2.6, seg: 12 });
  s.ball(0, 0.23, -0.72, [0.18, 0.17, 0.19], STRAW, { seg: 12 });
  s.both(() => {
    s.tube([[0.2, 0.2, -0.36], [0.33, 0.13, -0.12], [0.36, 0.12, 0.12]], 0.06, STRAW, { seg: 7, smooth: 6 });
    s.tube([[0.1, 0.18, 0.12], [0.14, 0.16, 0.5], [0.15, 0.15, 0.82]], 0.075, STRAW, { seg: 7, smooth: 6 });
  });
  // Bandages: round the head, the middle and one whole leg.
  for (const [z, r] of [[-0.12, 0.235], [0.0, 0.215]]) s.at(0, 0.22, z, () => s.cyl(0, -0.04, 0, r, r, 0.08, LINEN, { seg: 13, flat: 0.74 }), { rx: Math.PI / 2 });
  s.at(0, 0.24, -0.76, () => s.cyl(0, -0.035, 0, 0.19, 0.19, 0.07, LINEN, { seg: 12 }), { rx: 0.5 });
  if (!s.mid) return;
  for (let i = 0; i < 5; i++) s.at(0.13 + i * 0.006, 0.165, 0.3 + i * 0.11, () => s.cyl(0, -0.03, 0, 0.09, 0.09, 0.06, LINEN, { seg: 9 }), { rx: Math.PI / 2 });
  if (s.fine) for (const x of [-0.065, 0.065]) for (const k of [-1, 1]) s.at(x, 0.395, -0.66, () => s.box(0, 0, 0, 0.016, 0.012, 0.07, C.ink, { centre: true, bevel: 0.003 }), { ry: k * 0.78 });
  s.at(-0.62, 0, 0.55, () => { s.box(0, 0, 0, 0.26, 0.2, 0.36, C.teal, { bevel: 0.03 }); s.box(0, 0.2, 0, 0.06, 0.012, 0.2, C.white, { bevel: 0.003 }); s.box(0, 0.2, 0, 0.18, 0.012, 0.065, C.white, { bevel: 0.003 }); });
}
