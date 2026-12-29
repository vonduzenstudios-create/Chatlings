import { accent, C, darker, Glow, lit, metal, primary, secondary, Slot, slot } from '../kit/paint';
import { Motion, type Sculpt, type V3 } from '../kit/sculpt';

/** What carries people to the arena island and home again. */

/** The hull is this long and thick, and its middle is this high above the hatch. */
const LONG = 23, THICK = 7.2, UP = 10;

/** It hangs in the air by its hatch: the middle of the gondola's floor is at y = 0. */
export function airship(s: Sculpt) {
  const n = 14, wood = { c: C.wood, shine: 0.2 }, dark = { c: C.woodDark, shine: 0.2 }, brass = metal(C.brass, 0.8);
  const hull = (a: number, v: number, out = 0): V3 => {
    // Blunt in front, slender behind.
    const z = Math.cos(v * Math.PI), r = THICK * Math.sin(v * Math.PI) ** (z > 0 ? 0.62 : 0.85) + out;
    return [Math.sin(a) * r, UP - Math.cos(a) * r, z * LONG];
  };
  for (let i = 0; i < n; i++) {
    s.cloth(4, 28, (u, v) => hull(((i + u) / n) * Math.PI * 2, v), i % 2 ? C.cream : primary(), { centre: [0, UP, 0] });
  }
  // Hoops of brass, a cap on the nose, and a golden band.
  for (const v of [0.2, 0.5, 0.77]) s.tube(Array.from({ length: 29 }, (_, i): V3 => hull((i / 28) * Math.PI * 2, v, 0.03)), 0.13, brass, { seg: 6, closed: true });
  s.ball(0, UP, LONG - 0.1, [1.5, 1.5, 0.9], brass, { seg: 14 });
  // Fins.
  for (const turn of [0, 1, 2, 3]) s.at(0, UP, 0, () => s.at(0, 0, -15.5, () => s.slab(0, 0, 0, [[1.5, -3.6], [8.2, -7.2], [8.6, -2.8], [4.2, 3.4]], 0.3, accent(), { bevel: 0.1 }), { ry: Math.PI / 2 }), { rz: (turn * Math.PI) / 2 });

  // The gondola, with a rail round its deck and lanterns.
  s.box(0, 0, 0, 3, 0.35, 11, dark, { bevel: 0.12 });
  s.box(0, 0.35, 0.4, 2.7, 1.9, 9.2, wood, { bevel: 0.16 });
  s.box(0, 2.2, 0.4, 3, 0.2, 9.6, dark, { bevel: 0.07 });
  s.ball(0, 1.1, 5, [1.3, 1.05, 1.5], { c: 0x8fd0e0, shine: 0.8 }, { seg: 14 });
  s.both(() => { for (let i = 0; i < 5; i++) s.at(1.36, 0.85, -2.9 + i * 1.65, () => { s.box(0, 0, 0, 1.1, 0.95, 0.08, brass, { bevel: 0.03 }); s.box(0, 0.09, 0.03, 0.92, 0.77, 0.08, lit(0xffd98a, Glow.lamp), { bevel: 0.02 }); }, { ry: Math.PI / 2 }); });
  // The hatch that people are pulled up through.
  s.lathe(0, -0.14, 0, [[1.05, 0], [1.35, 0], [1.35, 0.2], [1.05, 0.2]], brass, { seg: 18 });
  if (s.mid) {
    s.both(() => { for (const z of [-4.2, -1.2, 1.8, 4.6]) s.tube([[1.3, 2.3, z], [2.2, UP - THICK + 1.1, z * 1.12]], 0.06, C.cream, { seg: 5 }); });
    // Bunting from bow to stern.
    s.both(() => { for (let i = 0; i < 12; i++) s.at(1.52, 0.28, -4.9 + i * 0.9, () => s.slab(0, 0, 0, [[-0.28, 0], [0, -0.6], [0.28, 0]], 0.03, [C.coral, C.yellow, C.teal][i % 3], { bevel: 0.01 }), { ry: Math.PI / 2 }); });
  }
  // Two engines on outriggers. Their propellers never stop.
  s.both(() => {
    s.tube([[1.3, 1.6, -3.2], [4.4, 2.6, -3.6]], 0.16, dark, { seg: 7 });
    s.ball(4.6, 2.6, -3.6, [0.75, 0.75, 1.5], secondary(), { seg: 12 });
    s.moving(Motion.spinZ, [4.6, 2.6, -5.3], () => {
      s.ball(4.6, 2.6, -5.2, [0.26, 0.26, 0.4], brass, { seg: 8 });
      for (const k of [0, 1, 2]) s.at(4.6, 2.6, -5.3, () => s.box(0, 0, 0, 0.36, 1.75, 0.07, dark, { bevel: 0.03 }), { rz: (k * Math.PI * 2) / 3 });
    });
  });
}

/** Where it is tied up by its nose. `h` is the height of the ring at the top. */
export const MAST_TOP = 30;
export function mooringMast(s: Sculpt) {
  const steel = metal(0x8b95a1, 0.5), h = MAST_TOP, foot = 2.6, top = 0.55;
  const leg = (k: number, y: number): V3 => { const r = foot + (top - foot) * (y / h), a = (k / 4) * Math.PI * 2 + Math.PI / 4; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
  s.box(0, 0, 0, 5.4, 0.5, 5.4, C.stone, { bevel: 0.1 });
  for (let k = 0; k < 4; k++) {
    s.tube([leg(k, 0.3), leg(k, h - 0.8)], 0.14, steel, { seg: 6 });
    if (s.mid) for (let i = 0; i < 7; i++) s.tube([leg(k, 0.5 + i * 4), leg(k + 1, 4.5 + i * 4 - 0.3)], 0.07, C.coral, { seg: 5 });
  }
  s.cyl(0, h - 1.1, 0, 1.3, 1.3, 0.25, darker(C.wood, 0.1), { seg: 14, bevel: 0.05 });
  s.cyl(0, h - 0.9, 0, 0.35, 0.22, 0.9, metal(C.brass, 0.8), { seg: 10 });
  s.ball(0, h + 0.2, 0, 0.32, lit(0xffc35c), { seg: 10 });
}

/** Over somebody who holds on to its lines with both hands. Their feet are at y = 0. */
export function parachute(s: Sculpt) {
  const n = 10, wide = 1.9, y0 = 4.1, high = 1.5;
  const edge = (a: number, v: number, sag = 0): V3 => { const q = Math.sin(v * 1.5); return [Math.sin(a) * wide * q, y0 + high * Math.cos(v * 1.5) + sag, Math.cos(a) * wide * q]; };
  for (let i = 0; i < n; i++) s.cloth(3, 5, (u, v) => edge(((i + u) / n) * Math.PI * 2, v, Math.sin(u * Math.PI) * 0.1 * v), i % 2 ? C.cream : primary(), { back: i % 2 ? 0xd9d4c6 : primary(0.8) });
  if (s.mid) for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, [x, y, z] = edge(a, 1); s.tube([[x, y, z], [(x > 0 ? 1 : -1) * 0.34, 2.02, 0.05]], 0.012, C.cream, { seg: 3 }); }
}

/** A bunch of them that carries somebody up, in the same hands. */
export function balloons(s: Sculpt) {
  const all: [number, number, number, number][] = [[0, 5.1, 0, 0], [0.75, 4.5, 0.3, 1], [-0.72, 4.45, 0.28, 2], [0.12, 4.3, -0.75, 3], [-0.1, 4.05, 0.72, 4]];
  for (const [x, y, z, k] of all) {
    const paint = k === 0 ? slot(Slot.primary, 1, 0.5) : metal([C.coral, C.yellow, C.teal, C.purple][k - 1], 0.5);
    s.ball(x, y, z, [0.56, 0.66, 0.56], paint, { seg: 12 });
    s.cyl(x, y - 0.74, z, 0.09, 0.03, 0.1, paint, { seg: 6 });
    if (s.mid) s.tube([[x, y - 0.72, z], [x * 0.25, 2.9, z * 0.25], [0, 2.04, 0.05]], 0.012, C.cream, { seg: 3 });
  }
}
