import { C, darker, Glow, lighter, lit, metal, type Paint } from '../kit/paint';
import { Motion, type Sculpt, type V2, type V3 } from '../kit/sculpt';

/** What makes the town square the town square. */

/** One of the town's round-headed people, cast in metal. Arms run from the shoulder to the hand. */
function chatling(s: Sculpt, paint: Paint, eyes: Paint, arms: readonly (readonly V3[])[]) {
  for (const k of [-1, 1]) {
    s.tube([[k * 0.13, 0.85, 0], [k * 0.19, 0.45, 0.05], [k * 0.2, 0.08, 0]], [0.13, 0.11, 0.09], paint, { seg: 9 });
    s.ball(k * 0.2, 0.08, 0.07, [0.11, 0.08, 0.19], paint, { seg: 9 });
  }
  s.lathe(0, 0.75, 0, [[0.2, 0], [0.26, 0.05], [0.24, 0.4], [0.27, 0.62], [0.12, 0.78], [0, 0.8]], paint, { seg: 14, flat: 0.75, smooth: true });
  s.ball(0, 1.95, 0, [0.38, 0.41, 0.36], paint, { seg: 18, pow: 2.3 });
  s.ball(0, 1.9, 0.36, 0.05, paint, { seg: 7 });
  if (s.mid) {
    for (const k of [-1, 1]) s.ball(k * 0.13, 1.97, 0.345, [0.035, 0.055, 0.025], eyes, { seg: 7 });
    s.tube([[-0.12, 1.79, 0.325], [0, 1.75, 0.345], [0.12, 1.79, 0.325]], 0.018, eyes, { seg: 5, smooth: 6 });
  }
  for (const arm of arms) {
    s.tube(arm, arm.map((_, i) => 0.09 - i * 0.01), paint, { seg: 8 });
    s.ball(...arm[arm.length - 1], 0.1, paint, { seg: 9 });
  }
}

/** Half the size of the speech bubble. */
const BUBBLE = [2.35, 1.55, 0.95] as const;

/** A speech bubble with an exclamation mark on both sides: what every command starts with. Its middle is the origin. */
function bubble(s: Sculpt) {
  const white = lit(0xfffaf0, Glow.always), mark = lit(C.coral, Glow.always);
  s.ball(0, 0, 0, BUBBLE, white, { seg: 30, pow: 4 });
  s.slab(0.62, -BUBBLE[1] + 0.18, 0, [[-0.5, 0], [0.42, 0], [0.62, -0.95]], 0.7, white, { bevel: 0.12 });
  // A golden rim all the way round.
  const n = s.fine ? 44 : 22;
  const rim = Array.from({ length: n }, (_, i): V3 => {
    const a = (i / n) * Math.PI * 2, x = Math.sin(a), y = Math.cos(a), k = 1 / (x ** 4 + y ** 4) ** 0.25;
    return [x * k * BUBBLE[0], y * k * BUBBLE[1], 0];
  });
  s.tube(rim, 0.13, metal(C.gold, 0.7), { closed: true, seg: 7 });
  for (const k of [1, -1]) s.at(0, 0, 0, () => {
    s.slab(0, 0, BUBBLE[2], [[-0.36, 1], [0.36, 1], [0.2, -0.24], [-0.2, -0.24]], 0.22, mark, { bevel: 0.06 });
    s.at(0, -0.72, BUBBLE[2] - 0.11, () => s.cyl(0, 0, 0, 0.29, 0.29, 0.22, mark, { seg: 18, bevel: 0.06 }), { rx: Math.PI / 2 });
  }, { ry: k > 0 ? 0 : Math.PI });
}

/** How high the lights are tied to the monument, and how far from its middle. */
const TIED = { y: 10.35, r: 1.35 };
/** From the middle of the monument to the foot of a mast. */
export const MAST_AWAY = 13.4;

/**
 * The heart of town: a golden Chatling holds up what somebody has just typed. Round the foot, four bronze ones do
 * what they were told: fish, train, work and go home. People sit on the step round the water.
 */
export function monument(s: Sculpt) {
  const water = { c: 0x5fc0d8, shine: 0.8 }, stone = C.stoneLight, gold = metal(C.gold, 0.85), goldDark = darker(C.gold, 0.55);
  s.lathe(0, 0, 0, [[6.6, 0], [6.6, 0.38], [6.5, 0.45], [5.95, 0.45], [5.9, 0.82], [6.02, 0.86], [6.02, 1], [5.5, 1], [5.45, 0.5], [0, 0.5]], stone, { seg: 48, shade: [0.8, 1.02] });
  s.cyl(0, 0.5, 0, 5.47, 5.47, 0.28, water, { seg: 48, bevel: 0.01 });
  // The foot, in three tiers.
  s.lathe(0, 0.5, 0, [[2.75, 0], [2.7, 0.75], [2.85, 0.8], [2.85, 1], [2.2, 1.05], [2.1, 2.1], [2.3, 2.2], [2.3, 2.42], [1.6, 2.5], [1.42, 3.7], [1.75, 3.85], [1.75, 4.1], [0, 4.1]], stone, { seg: 8, from: Math.PI / 8, shade: [0.82, 1.02] });
  if (s.mid) for (let i = 0; i < 4; i++) s.at(0, 1.72, 0, () => {
    s.box(0, 0, 1.99, 1.05, 0.72, 0.1, metal(C.brass, 0.7), { bevel: 0.03 });
    if (s.fine) for (const [y, w] of [[0.46, 0.7], [0.3, 0.78], [0.14, 0.5]]) s.box(0, y, 2.04, w, 0.05, 0.03, goldDark, { bevel: 0.005 });
  }, { ry: (i * Math.PI) / 2 });

  // Water falls from lion-sized spouts between the bronzes, and jets rise from the rim.
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2, p = (r: number, y: number): V3 => [Math.sin(a) * r, y, Math.cos(a) * r];
    s.moving(Motion.flag, p(2.7, 1.4), () => s.tube([p(2.7, 1.42), p(3.2, 1.42), p(3.6, 1.15), p(3.75, 0.76)], [0.16, 0.2, 0.18, 0.26], { c: 0xbfeaf4, shine: 0.6 }, { seg: 8, smooth: 12 }));
    if (s.mid) s.cyl(...p(3.78, 0.76), 0.62, 0.55, 0.05, 0xe6f8fc, { seg: 12 });
  }
  const jets = s.mid ? 16 : 8;
  for (let i = 0; i < jets; i++) {
    const a = ((i + 0.5) / jets) * Math.PI * 2, p = (r: number, y: number): V3 => [Math.sin(a) * r, y, Math.cos(a) * r];
    s.moving(Motion.flag, p(5.4, 0.9), () => s.tube([p(5.4, 0.85), p(5.1, 1.75), p(4.7, 2), p(4.35, 1.6), p(4.15, 0.78)], [0.04, 0.055, 0.06, 0.06, 0.09], { c: 0xbfeaf4, shine: 0.6 }, { seg: 6, smooth: 14 }));
    if (s.fine) s.cyl(...p(4.15, 0.76), 0.26, 0.22, 0.04, 0xe6f8fc, { seg: 9 });
  }

  // The four commands, in bronze.
  const bronze = metal(lighter(C.brass, 0.05), 0.75), eyes = darker(C.brass, 0.6), dark = metal(darker(C.brass, 0.3), 0.6);
  const tasks: [arms: V3[][], more: () => void][] = [
    [[[[-0.27, 1.38, 0], [-0.3, 1.12, 0.25], [-0.06, 1.12, 0.44]], [[0.27, 1.38, 0], [0.3, 1.18, 0.25], [0.06, 1.24, 0.46]]], () => {
      s.tube([[-0.06, 1.05, 0.38], [0.04, 1.6, 1], [0.1, 1.95, 1.75]], [0.035, 0.03, 0.015], dark, { seg: 6, smooth: 6 });
      if (s.mid) s.tube([[0.1, 1.95, 1.75], [0.1, 0.5, 1.8]], 0.012, C.white, { seg: 4 });
    }],
    [[[[-0.27, 1.38, 0], [-0.42, 1.2, 0.3], [-0.2, 1.42, 0.5]], [[0.27, 1.38, 0], [0.36, 1.4, 0.4], [0.2, 1.45, 0.78]]], () => {
      s.lathe(0, 2.08, 0, [[0.385, 0], [0.4, 0.05], [0.375, 0.1]], dark, { seg: 16 });
      for (const k of [-1, 1]) s.ball(k * 0.2, 1.43 + (k > 0 ? 0.02 : 0), k > 0 ? 0.8 : 0.52, 0.15, dark, { seg: 9 });
    }],
    [[[[-0.27, 1.38, 0], [-0.42, 1.12, 0.2], [-0.34, 1.08, 0.46]], [[0.27, 1.38, 0], [0.42, 1.12, 0.2], [0.34, 1.08, 0.46]]], () => {
      s.box(0, 0.98, 0.55, 0.66, 0.5, 0.5, dark, { bevel: 0.03 });
      if (s.mid) for (const y of [1, 1.38]) s.box(0, y, 0.55, 0.72, 0.09, 0.56, bronze, { bevel: 0.015 });
    }],
    [[[[-0.27, 1.38, 0], [-0.4, 1.12, 0.2], [-0.2, 1.06, 0.46]], [[0.27, 1.38, 0], [0.4, 1.12, 0.2], [0.2, 1.06, 0.46]]], () => {
      s.box(0, 1.08, 0.5, 0.42, 0.34, 0.36, bronze, { bevel: 0.02 });
      s.box(0, 1.41, 0.5, 0.56, 0.26, 0.48, dark, { bevel: 0.02, taper: [1, 0.05] });
      s.box(0, 1.1, 0.69, 0.11, 0.18, 0.02, lit(C.lampLight), { bevel: 0.005 });
    }],
  ];
  tasks.forEach(([arms, more], i) => s.at(0, 0, 0, () => {
    s.lathe(0, 0.5, 4, [[0.78, 0], [0.74, 0.62], [0.84, 0.68], [0.84, 0.82], [0, 0.82]], stone, { seg: 8, from: Math.PI / 8 });
    s.at(0, 1.32, 4, () => { chatling(s, bronze, eyes, arms); more(); }, { s: 0.92 });
  }, { ry: Math.PI / 4 + (i * Math.PI) / 2 }));

  // And the one who holds it all up.
  s.at(0, 4.6, 0, () => {
    chatling(s, gold, goldDark, [-1, 1].map((k): V3[] => [[k * 0.27, 1.4, 0], [k * 0.56, 1.72, 0.03], [k * 0.52, 2.38, 0.05]]));
    if (s.mid) { s.at(0, 1.33, 0, () => s.lathe(0, 0, 0, [[0.2, 0], [0.27, 0.05], [0.27, 0.14], [0.18, 0.18]], metal(C.coral, 0.4), { seg: 14, flat: 0.8 })); s.slab(0.16, 1.32, 0.24, [[-0.08, 0], [0.08, 0], [0.12, -0.42], [-0.06, -0.42]], 0.05, metal(C.coral, 0.4), { bevel: 0.01 }); }
  }, { s: 2.35 });
  s.moving(Motion.spinY, [0, 0, 0], () => s.at(0, 12.75, 0, () => bubble(s)));
  s.grounded(0.6);
}

/** A mast and a string of lights and pennants up to the hands of the monument, which stands MAST_AWAY metres in front of it. */
export function stringLights(s: Sculpt) {
  const iron = 0x2f4a52, top = 5;
  s.lathe(0, 0, 0, [[0.24, 0], [0.24, 0.18], [0.14, 0.3], [0.11, 0.8], [0.07, 0.95], [0.055, top - 0.1], [0.1, top], [0, top + 0.02]], iron, { seg: 9 });
  s.ball(0, top + 0.1, 0, 0.14, metal(C.gold), { seg: 10 });
  const at = (t: number): V3 => [0, top - 0.05 + (TIED.y - top) * t - Math.sin(t * Math.PI) * 1.25, t * (MAST_AWAY - TIED.r)];
  const n = 15, bends = s.mid ? 24 : 8, flags = [C.coral, C.yellow, C.teal, C.white, C.purple, C.orange];
  s.tube(Array.from({ length: bends + 1 }, (_, i) => at(i / bends)), 0.022, C.ink, { seg: 4, caps: 'none' });
  for (let i = 0; i < n; i++) {
    const [x, y, z] = at((i + 0.7) / n);
    s.ball(x, y - 0.11, z, s.mid ? 0.1 : 0.14, lit(C.lampLight), { seg: 8 });
    if (!s.mid) continue;
    const [fx, fy, fz] = at((i + 0.2) / n), flag: V2[] = [[-0.19, 0], [0.19, 0], [0, -0.42]];
    s.moving(Motion.flag, [fx, fy, fz], () => s.at(fx, fy, fz, () => s.slab(0, 0, 0, flag, 0.02, flags[i % flags.length], { bevel: 0.004 }), { ry: Math.PI / 2 }));
  }
}
