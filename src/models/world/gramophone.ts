import { C, darker, metal } from '../kit/paint';
import type { Sculpt, V3 } from '../kit/sculpt';

/** The gramophone for musical chairs, in the three parts that move by themselves on the stage, and as one giant piece on its green. */

/** The box of the gramophone, with its crank and the arm that lies on the record. */
export function box(s: Sculpt) {
  const wood = { c: C.wood, shine: 0.25 }, dark = { c: C.woodDark, shine: 0.2 }, brass = metal(C.brass, 0.8);
  s.box(0, 0, 0, 2.3, 0.2, 2.1, dark, { bevel: 0.05 });
  s.box(0, 0.2, 0, 2.05, 0.95, 1.85, wood, { bevel: 0.06, shade: [0.85, 1.05] });
  s.box(0, 1.15, 0, 2.25, 0.14, 2.05, dark, { bevel: 0.05 });
  s.box(0, 0.42, 0.93, 1.5, 0.52, 0.05, darker(C.wood, 0.25), { bevel: 0.02 });
  if (s.mid) for (let i = 0; i < 7; i++) s.box(-0.6 + i * 0.2, 0.47, 0.965, 0.07, 0.42, 0.03, brass, { bevel: 0.01 });
  s.cyl(0, 1.28, 0.1, 0.84, 0.84, 0.06, C.ink, { seg: 28 });
  // The crank.
  s.tube([[1.02, 0.7, 0], [1.45, 0.7, 0], [1.45, 0.32, 0], [1.75, 0.32, 0]], 0.045, brass, { seg: 8 });
  s.ball(1.8, 0.32, 0, 0.1, C.coral, { seg: 10 });
  // The arm, from the back corner to the record.
  s.lathe(-0.85, 1.28, -0.7, [[0.17, 0], [0.13, 0.12], [0.09, 0.4], [0, 0.42]], brass, { seg: 12 });
  s.tube([[-0.85, 1.62, -0.7], [-0.78, 1.66, -0.2], [-0.42, 1.52, 0.3]], [0.06, 0.055, 0.045], brass, { seg: 8, smooth: 8 });
  s.cyl(-0.4, 1.38, 0.32, 0.1, 0.12, 0.12, brass, { seg: 10 });
}

export function record(s: Sculpt) {
  s.cyl(0, 0, 0, 0.8, 0.8, 0.035, { c: 0x17181d, shine: 0.45 }, { seg: 32, bevel: 0.008 });
  if (s.mid) for (const r of [0.72, 0.6, 0.48]) s.lathe(0, 0.036, 0, [[r, 0], [r, 0.004], [r - 0.025, 0.004], [r - 0.025, 0]], 0x3a3c46, { seg: 32 });
  s.cyl(0, 0.03, 0, 0.27, 0.27, 0.014, C.coral, { seg: 20 });
  // Off centre, so that it can be seen to turn.
  s.box(0.13, 0.042, 0, 0.14, 0.008, 0.1, C.cream, { bevel: 0.002 });
  s.at(0, 0.038, 0, () => s.box(0.5, 0, 0, 0.42, 0.006, 0.05, 0x8a8d99, { bevel: 0.001 }));
  s.cyl(0, 0.03, 0, 0.035, 0.03, 0.09, metal(C.gold), { seg: 8 });
}

/** A brass flower, made to stand behind the record and face the front. It swells with the beat, so it is a shape of its own. */
export function horn(s: Sculpt) {
  const brass = metal(C.gold, 0.8), inside = metal(0xe08a3c, 0.45);
  s.tube([[0, 0, 0], [0, 0.55, -0.16], [0, 1.05, -0.12], [0, 1.4, 0.12]], [0.09, 0.12, 0.17, 0.24], brass, { seg: 14, smooth: 12, caps: 'none' });
  s.at(0, 1.4, 0.12, () => {
    const petals = 9, rings: [r: number, along: number][] = [[0.24, 0], [0.32, 0.4], [0.5, 0.85], [0.86, 1.25], [1.32, 1.5]];
    const at = (k: number, a: number, inner: number): V3 => {
      const i = Math.min(rings.length - 2, Math.floor(k * (rings.length - 1))), f = k * (rings.length - 1) - i;
      const r0 = rings[i][0] + (rings[i + 1][0] - rings[i][0]) * f, y = rings[i][1] + (rings[i + 1][1] - rings[i][1]) * f;
      const r = (r0 - inner) * (1 + 0.13 * k * k * Math.cos(a * petals));
      return [Math.sin(a) * r, Math.cos(a) * r, y];
    };
    s.cloth(54, 12, (u, v) => at(v, u * Math.PI * 2, 0), brass, { closed: true, back: inside });
  }, { rx: -0.32 });
}

/** All of it, as large as a house once it is scaled up. It faces +z. */
export function gramophone(s: Sculpt) {
  box(s);
  s.at(0, 1.34, 0.1, () => record(s), { ry: 0.6 });
  s.at(0.05, 1.28, -0.72, () => horn(s), { s: 1.25 });
}

/** The round platform on the lawn that the stage rolls out from: a record lying on a ring of bricks. */
export function recordStage(s: Sculpt) {
  s.cyl(0, 0, 0, 4.1, 4, 0.2, C.brick, { seg: 40, bevel: 0.05 });
  s.cyl(0, 0.2, 0, 3.86, 3.86, 0.1, { c: 0x23242c, shine: 0.4 }, { seg: 40, bevel: 0.03 });
  if (s.mid) for (const r of [3.5, 3, 2.5, 2]) s.lathe(0, 0.3, 0, [[r, 0], [r, 0.008], [r - 0.06, 0.008], [r - 0.06, 0]], 0x3a3c46, { seg: 40 });
  s.cyl(0, 0.3, 0, 1.25, 1.25, 0.015, C.coral, { seg: 28 });
  s.cyl(0, 0.3, 0, 0.12, 0.1, 0.05, metal(C.gold), { seg: 10 });
}
