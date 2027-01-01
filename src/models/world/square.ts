import { C, darker, Glow, lighter, lit, metal, type Paint } from '../kit/paint';
import { Motion, type Sculpt, type V2, type V3 } from '../kit/sculpt';
import { MASTS } from '../../engine/sim/square';

/** What makes the town square the town square. */

/** Water in an arc from one point to another, `rise` metres above the first at its highest. It spreads on its way. */
function jet(s: Sculpt, from: V3, to: V3, rise: number, thin: number, wide: number, paint: Paint) {
  const n = s.fine ? 18 : s.mid ? 9 : 5, drop = from[1] + rise - to[1], up = Math.sqrt(rise) / (Math.sqrt(rise) + Math.sqrt(drop));
  const points = Array.from({ length: n + 1 }, (_, i): V3 => {
    const k = i / n, off = k < up ? rise * (1 - k / up) ** 2 : drop * ((k - up) / (1 - up)) ** 2;
    return [from[0] + (to[0] - from[0]) * k, from[1] + rise - off, from[2] + (to[2] - from[2]) * k];
  });
  s.tube(points, points.map((_, i) => thin + (wide - thin) * (i / n) ** 1.5), paint, { seg: s.fine ? 8 : 6 });
}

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

/** Water that runs over the rim of a bowl all the way round, in so many sheets with a gap between them, down to a height. */
function spill(s: Sculpt, r: number, y: number, out: number, low: number, sheets: number, cover: number) {
  const water = { c: 0xbfeaf4, shine: 0.6 };
  for (let i = 0; i < sheets; i++) {
    const a = ((i + 0.5) / sheets) * Math.PI * 2, wide = ((Math.PI * 2) / sheets) * cover;
    s.moving(Motion.flag, [Math.sin(a) * r, y, Math.cos(a) * r], () => s.cloth(6, 9, (u, v) => {
      // It gathers on its way down, and falls in folds.
      const turn = a + (u - 0.5) * wide * (1 - v * 0.3), away = r - 0.12 + (out + 0.12) * Math.sqrt(v) + Math.sin(u * Math.PI * 3 + i) * 0.035;
      return [Math.sin(turn) * away, y + 0.04 - (y + 0.04 - low) * Math.max(0, v - 0.08) / 0.92, Math.cos(turn) * away];
    }, water, { shade: [1.08, 0.94] }));
  }
}

/** How high the lights of the square are tied to the monument, and how far from its middle. */
const TIED = { y: 19.2, r: 2.2 };

/**
 * The heart of town: a golden Chatling holds up what somebody has just typed. Round the foot, four bronze ones do
 * what they were told: fish, train, work and go home. People sit on the step round the water.
 */
export function monument(s: Sculpt) {
  const water = { c: 0x5fc0d8, shine: 0.8 }, falling = { c: 0xbfeaf4, shine: 0.6 }, foam = 0xe6f8fc, stone: Paint = { c: 0xe4ddcc, glow: Glow.flood };
  const gold: Paint = { c: C.gold, shine: 0.85, glow: Glow.flood }, goldDark = darker(C.gold, 0.55), goldTrim = metal(darker(C.gold, 0.12), 0.7);
  const round = (r: number, y: number, a: number): V3 => [Math.sin(a) * r, y, Math.cos(a) * r];
  s.lathe(0, 0, 0, [[11, 0], [11, 0.38], [10.9, 0.45], [10.3, 0.45], [10.25, 0.95], [10.4, 1], [10.4, 1.16], [9.7, 1.16], [9.64, 0.5], [0, 0.5]], stone, { seg: 64, shade: [0.84, 1.02] });
  if (s.mid) s.lathe(0, 0, 0, [[10.3, 0.84], [10.34, 0.88], [10.3, 0.93]], goldTrim, { seg: 64 });
  s.cyl(0, 0.5, 0, 9.66, 9.66, 0.28, water, { seg: 64, bevel: 0.01 });
  // Lamps on the rim.
  for (let i = 0; i < 16; i++) {
    const [x, y, z] = round(10.05, 1.14, ((i + 0.5) / 16) * Math.PI * 2);
    if (s.mid) s.lathe(x, y, z, [[0.16, 0], [0.1, 0.08], [0.07, 0.3], [0.15, 0.38]], goldTrim, { seg: 8 });
    s.ball(x, y + 0.5, z, 0.17, lit(C.lampLight), { seg: 9 });
  }

  // The foot: an upper basin that runs over all the way round, and a tower of stone with golden seams.
  s.lathe(0, 0.5, 0, [[2.9, 0], [2.7, 0.9], [3, 1.5], [4.7, 2.1], [5.1, 2.35], [5.1, 2.75], [4.75, 2.75], [4.6, 2.4], [0, 2.4]], stone, { seg: 32, shade: [0.8, 1.02], smooth: false });
  s.cyl(0, 2.85, 0, 4.68, 4.68, 0.24, water, { seg: 32, bevel: 0.01 });
  if (s.mid) s.lathe(0, 0.5, 0, [[5.1, 2.5], [5.17, 2.56], [5.1, 2.62]], goldTrim, { seg: 40 });
  spill(s, 5.1, 3.22, 0.6, 0.74, 16, 0.78);
  if (s.mid) for (let i = 0; i < 32; i++) s.cyl(...round(5.72, 0.77, ((i + 0.5) / 32) * Math.PI * 2), 0.42 + (i % 3) * 0.08, 0.36, 0.05, foam, { seg: 8 });
  s.lathe(0, 2.9, 0, [[2.95, 0], [2.9, 0.6], [3.15, 0.7], [3.15, 1], [2.35, 1.12], [2.15, 4.6], [2.5, 4.8], [2.5, 5.1], [2.05, 5.2], [1.85, 6.6], [2.3, 6.8], [2.3, 7.15], [1.9, 7.25], [0, 7.25]], stone, { seg: 8, from: Math.PI / 8, shade: [0.86, 1.02] });
  for (const [r, y] of [[3.19, 3.72], [2.54, 7.82], [2.34, 9.86]]) s.lathe(0, 0, 0, [[r, y - 0.07], [r + 0.06, y], [r, y + 0.07]], goldTrim, { seg: 8, from: Math.PI / 8 });
  for (let i = 0; i < 4; i++) s.at(0, 0, 0, () => {
    // A lion's share of water from every side, out of a golden shell.
    s.slab(0, 4.45, 2.25, Array.from({ length: 11 }, (_, k): V2 => { const a = (k / 10 - 0.5) * Math.PI * 1.1, r = k % 2 ? 0.62 : 0.74; return [Math.sin(a) * r, Math.cos(a) * r]; }), 0.4, gold, { bevel: 0.06 });
    s.moving(Motion.sway, [0, 3, 2.5], () => jet(s, [0, 4.5, 2.4], [0, 3.1, 3.72], 0.12, 0.1, 0.17, falling));
    if (s.mid) {
      s.cyl(0, 3.1, 3.74, 0.6, 0.52, 0.05, foam, { seg: 12 });
      s.box(0, 5.55, 2.02, 1.35, 1.5, 0.14, gold, { bevel: 0.04 });
      for (const [y, w] of [[6.6, 0.9], [6.32, 1], [6.04, 0.8], [5.76, 0.5]]) s.box(0, y, 2.1, w, 0.07, 0.04, goldDark, { bevel: 0.005 });
    }
    s.at(0, 0, 0, () => s.lathe(0, 3.9, 2.9, [[0.34, 0], [0.26, 0.2], [0.44, 0.7], [0.36, 1], [0.15, 1.2], [0, 1.6]], gold, { seg: 10, smooth: true }), { ry: Math.PI / 4 });
  }, { ry: (i * Math.PI) / 2 });

  // Jets in a ring, from the rim towards the middle, and tall ones straight up between the bronzes.
  const jets = s.mid ? 24 : 12;
  for (let i = 0; i < jets; i++) {
    const a = ((i + 0.5) / jets) * Math.PI * 2;
    s.moving(Motion.sway, round(9.3, 0.8, a), () => jet(s, round(9.4, 0.8, a), round(6.9, 0.78, a), 2.3, 0.035, 0.085, falling));
    if (s.fine) s.cyl(...round(6.9, 0.77, a), 0.32, 0.26, 0.04, foam, { seg: 9 });
  }
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2, [x, , z] = round(7.9, 0, a);
    s.moving(Motion.sway, [x, 0.8, z], () => {
      s.lathe(x, 0.76, z, [[0.26, 0], [0.12, 0.4], [0.07, 1.6], [0.07, 3], [0.13, 3.4], [0.1, 3.62], [0, 3.7]], falling, { seg: 8, smooth: true });
      // At the top it falls apart to all sides.
      if (s.mid) for (let k = 0; k < 7; k++) { const t = (k / 7) * Math.PI * 2; jet(s, [x, 4.2, z], [x + Math.sin(t) * 0.62, 0.78, z + Math.cos(t) * 0.62], 0.22, 0.05, 0.03, falling); }
    });
    if (s.mid) s.cyl(x, 0.77, z, 0.75, 0.66, 0.06, foam, { seg: 12 });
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
    s.lathe(0, 0.5, 7.5, [[1.25, 0], [1.2, 1], [1.35, 1.1], [1.35, 1.34], [0, 1.34]], stone, { seg: 8, from: Math.PI / 8 });
    if (s.mid) s.lathe(0, 0.5, 7.5, [[1.35, 1.15], [1.39, 1.22], [1.35, 1.29]], goldTrim, { seg: 8, from: Math.PI / 8 });
    s.at(0, 1.84, 7.5, () => { chatling(s, bronze, eyes, arms); more(); }, { s: 1.5 });
  }, { ry: Math.PI / 4 + (i * Math.PI) / 2 }));

  // And the one who holds it all up.
  s.at(0, 10.05, 0, () => {
    chatling(s, gold, goldDark, [-1, 1].map((k): V3[] => [[k * 0.27, 1.4, 0], [k * 0.56, 1.72, 0.03], [k * 0.52, 2.38, 0.05]]));
    if (s.mid) { s.at(0, 1.33, 0, () => s.lathe(0, 0, 0, [[0.2, 0], [0.27, 0.05], [0.27, 0.14], [0.18, 0.18]], metal(C.coral, 0.4), { seg: 14, flat: 0.8 })); s.slab(0.16, 1.32, 0.24, [[-0.08, 0], [0.08, 0], [0.12, -0.42], [-0.06, -0.42]], 0.05, metal(C.coral, 0.4), { bevel: 0.01 }); }
  }, { s: 4.1 });
  s.moving(Motion.spinY, [0, 0, 0], () => s.at(0, 25, 0, () => bubble(s), { s: 1.95 }));
  s.grounded(0.6);
}

/** A mast and a string of lights and pennants up to something twice as high, thirteen metres in front of it. */
export function stringLights(s: Sculpt) {
  const iron = 0x2f4a52, top = 5, end = { y: 10.35, z: 12.05 };
  s.lathe(0, 0, 0, [[0.24, 0], [0.24, 0.18], [0.14, 0.3], [0.11, 0.8], [0.07, 0.95], [0.055, top - 0.1], [0.1, top], [0, top + 0.02]], iron, { seg: 9 });
  s.ball(0, top + 0.1, 0, 0.14, metal(C.gold), { seg: 10 });
  const at = (t: number): V3 => [0, top - 0.05 + (end.y - top) * t - Math.sin(t * Math.PI) * 1.25, t * end.z];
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

/** One of the masts round the town square: lanterns, baskets of flowers, and a long string of lights up to the hands of the monument. */
export function squareLights(s: Sculpt) {
  const iron = 0x2a4048, top = 9.2, gold = metal(C.gold, 0.75), long = MASTS.r - TIED.r;
  s.lathe(0, 0, 0, [[0.45, 0], [0.45, 0.25], [0.3, 0.4], [0.26, 1], [0.34, 1.1], [0.16, 1.3], [0.12, 4.4], [0.1, top - 0.2], [0.2, top], [0, top + 0.04]], iron, { seg: 10 });
  for (const y of [0.33, 1.1, 4.4]) s.cyl(0, y - 0.06, 0, y < 1 ? 0.42 : y < 2 ? 0.37 : 0.2, y < 1 ? 0.42 : y < 2 ? 0.37 : 0.2, 0.12, gold, { seg: 10, bevel: 0.03 });
  s.ball(0, top + 0.26, 0, 0.28, gold, { seg: 12 });
  // Lanterns on two arms across, and flowers under them.
  for (const k of [-1, 1]) {
    s.tube([[0, 4.2, 0], [k * 0.45, 4.75, 0], [k * 0.9, 4.6, 0]], 0.05, iron, { seg: 6, smooth: s.mid ? 8 : 3 });
    s.box(k * 0.9, 4, 0, 0.3, 0.46, 0.3, lit(C.lampLight), { taper: 1.3, bevel: 0.03 });
    if (s.mid) { s.box(k * 0.9, 4.46, 0, 0.5, 0.14, 0.5, iron, { taper: 0.4, bevel: 0.02 }); s.ball(k * 0.9, 4.66, 0, 0.07, gold, { seg: 6 }); s.blob(k * 0.46, 3.1, 0, [0.38, 0.3, 0.38], C.leaf, { detail: 1, seed: k + 2 }); }
    if (s.fine) for (let i = 0; i < 9; i++) { const a = i * 2.4; s.ball(k * 0.46 + Math.sin(a) * 0.32, 3.14 + (i % 3) * 0.1, Math.cos(a) * 0.32, 0.08, [C.coral, C.pink, C.yellow][i % 3], { seg: 6 }); }
  }
  const at = (t: number): V3 => [0, top - 0.05 + (TIED.y - top) * t - Math.sin(t * Math.PI) * 2.6, t * long];
  const n = 30, bends = s.mid ? 30 : 10, flags = [C.coral, C.yellow, C.teal, C.white, C.purple, C.orange];
  s.tube(Array.from({ length: bends + 1 }, (_, i) => at(i / bends)), 0.03, C.ink, { seg: 4, caps: 'none' });
  for (let i = 0; i < n; i++) {
    const [x, y, z] = at((i + 0.7) / n);
    if (s.fine) s.ball(x, y - 0.16, z, 0.15, lit(C.lampLight), { seg: 8 });
    else s.box(x, y - 0.16, z, 0.26, 0.26, 0.26, lit(C.lampLight), { centre: true, bevel: 0 });
    if (!s.mid) continue;
    const [fx, fy, fz] = at((i + 0.2) / n), flag: V2[] = [[-0.26, 0], [0.26, 0], [0, -0.58]];
    s.moving(Motion.flag, [fx, fy, fz], () => s.at(fx, fy, fz, () => s.slab(0, 0, 0, flag, 0.02, flags[i % flags.length], { bevel: 0.004 }), { ry: Math.PI / 2 }));
  }
}

/** A fountain of three bowls, one above the other, with a step round it to sit on. */
export function sideFountain(s: Sculpt) {
  const stone: Paint = { c: 0xe4ddcc, glow: Glow.flood }, water = { c: 0x5fc0d8, shine: 0.8 }, gold = metal(C.gold, 0.8);
  s.lathe(0, 0, 0, [[4.6, 0], [4.6, 0.38], [4.5, 0.45], [4, 0.45], [3.95, 0.88], [4.08, 0.92], [4.08, 1.06], [3.6, 1.06], [3.55, 0.5], [0, 0.5]], stone, { seg: 40, shade: [0.84, 1.02] });
  s.cyl(0, 0.5, 0, 3.57, 3.57, 0.28, water, { seg: 40, bevel: 0.01 });
  s.lathe(0, 0.5, 0, [[0.9, 0], [0.62, 0.5], [0.5, 1.3], [0.9, 1.75], [2, 2.05], [2.12, 2.3], [1.9, 2.3], [1.75, 2.15], [0.5, 2.1], [0.36, 2.6], [0.34, 3.4], [0.6, 3.7], [1.15, 3.9], [1.22, 4.08], [1.06, 4.08], [0.3, 3.96], [0.22, 4.9], [0.34, 5], [0, 5.06]], stone, { seg: 24 });
  for (const [r, y] of [[2.13, 2.72], [1.23, 4.52]]) s.lathe(0, 0, 0, [[r, y - 0.05], [r + 0.05, y], [r, y + 0.05]], gold, { seg: 24 });
  s.ball(0, 5.85, 0, [0.5, 0.35, 0.3], gold, { seg: 14, pow: 3.2 });
  spill(s, 2.1, 2.82, 0.5, 0.76, 9, 0.8);
  spill(s, 1.2, 4.6, 0.34, 2.68, 7, 0.8);
  if (s.mid) for (let i = 0; i < 18; i++) { const a = ((i + 0.5) / 18) * Math.PI * 2; s.cyl(Math.sin(a) * 2.6, 0.77, Math.cos(a) * 2.6, 0.3 + (i % 3) * 0.06, 0.26, 0.05, 0xe6f8fc, { seg: 7 }); }
  if (s.mid) for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2; s.ball(Math.sin(a) * 3.84, 1.18, Math.cos(a) * 3.84, 0.13, lit(C.lampLight), { seg: 8 }); }
  s.grounded(0.5);
}

/** A tall lamp with five globes. */
export function candelabra(s: Sculpt) {
  const iron = 0x2a4048, gold = metal(C.gold, 0.75), globe = lit(C.lampLight);
  s.lathe(0, 0, 0, [[0.34, 0], [0.34, 0.22], [0.2, 0.36], [0.17, 0.9], [0.24, 1], [0.1, 1.15], [0.075, 3.5], [0.15, 3.6], [0.08, 3.75], [0.06, 4.5], [0.13, 4.56]], iron, { seg: 9 });
  if (s.mid) for (const [y, r] of [[0.95, 0.23], [3.58, 0.15]]) s.cyl(0, y, 0, r, r, 0.08, gold, { seg: 9, bevel: 0.02 });
  s.ball(0, 4.82, 0, 0.27, globe, { seg: 12 });
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2, p = (r: number, y: number): V3 => [Math.sin(a) * r, y, Math.cos(a) * r];
    if (s.mid) s.tube([p(0.05, 3.65), p(0.4, 3.45), p(0.64, 3.62), p(0.66, 3.86)], 0.035, iron, { seg: 5, smooth: s.fine ? 10 : 5 });
    s.ball(...p(0.66, 4.06), 0.2, globe, { seg: 10 });
  }
}

/** A column on either side of the way to the sea, with a golden Chatling on top: one with a fish, one with a book. */
export function statueColumn(s: Sculpt, v: number) {
  const stone: Paint = { c: 0xe4ddcc, glow: Glow.flood }, gold: Paint = { c: C.gold, shine: 0.85, glow: Glow.flood }, dark = darker(C.gold, 0.55);
  s.lathe(0, 0, 0, [[1.3, 0], [1.3, 0.4], [1.1, 0.5], [1.05, 1.5], [1.2, 1.6], [1.2, 1.8], [0.75, 1.95]], stone, { seg: 8, from: Math.PI / 8 });
  s.lathe(0, 1.9, 0, [[0.62, 0], [0.56, 3.5], [0.5, 7], [0.62, 7.15], [0.85, 7.7], [0.9, 8], [0, 8.02]], stone, { seg: 16 });
  for (const [r, y] of [[1.21, 1.7], [0.6, 2.2], [0.64, 8.9], [0.91, 9.8]]) s.cyl(0, y - 0.07, 0, r + 0.03, r + 0.03, 0.14, gold, { seg: y > 2 ? 16 : 8, bevel: 0.03 });
  s.at(0, 9.9, 0, () => {
    chatling(s, gold, dark, v ? [[[-0.27, 1.38, 0], [-0.42, 1.12, 0.2], [-0.16, 1.2, 0.46]], [[0.27, 1.38, 0], [0.42, 1.12, 0.2], [0.16, 1.2, 0.46]]] : [[[-0.27, 1.38, 0], [-0.5, 1.7, 0.1], [-0.42, 2.2, 0.2]], [[0.27, 1.38, 0], [0.4, 1.1, 0.1], [0.3, 0.9, 0.2]]]);
    if (v) { for (const k of [-1, 1]) s.at(k * 0.17, 1.26, 0.56, () => s.box(0, 0, 0, 0.34, 0.06, 0.46, metal(C.coral, 0.4), { bevel: 0.01 }), { rz: -k * 0.25, rx: -0.5 }); }
    else s.at(-0.42, 2.34, 0.22, () => { s.ball(0, 0, 0, [0.16, 0.42, 0.1], metal(C.teal, 0.5), { seg: 10 }); s.slab(0, 0.38, 0, [[0, -0.06], [0.2, 0.22], [-0.2, 0.22]], 0.05, metal(C.teal, 0.5), { bevel: 0.01 }); }, { rz: 0.5 });
  }, { s: 1.35 });
}

/** A raised bed with a clipped hedge round it, rows of flowers, and a tree cut to a ball on a cone. */
export function parterre(s: Sculpt, v: number) {
  const w = 4.5, d = 1.8, flowers = [[C.coral, C.yellow, C.white], [C.purple, C.pink, C.white], [C.red, C.orange, C.yellow]][v];
  s.box(0, 0, 0, w, 0.42, d, { c: 0xe4ddcc }, { bevel: 0.05 });
  s.box(0, 0.36, 0, w + 0.1, 0.1, d + 0.1, C.stoneLight, { bevel: 0.03 });
  for (const z of [-1, 1]) s.box(0, 0.44, z * (d / 2 - 0.2), w - 0.2, 0.26, 0.24, C.leafDark, { bevel: 0.07 });
  for (const x of [-1, 1]) s.box(x * (w / 2 - 0.2), 0.44, 0, 0.24, 0.26, d - 0.5, C.leafDark, { bevel: 0.07 });
  s.box(0, 0.44, 0, w - 0.5, 0.05, d - 0.5, 0x6b4a33, { bevel: 0.01 });
  const nx = s.fine ? 16 : s.mid ? 9 : 5, nz = s.mid ? 4 : 2;
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
    const x = -w / 2 + 0.5 + ((i + 0.5 + (k % 2) * 0.3 - 0.15) / nx) * (w - 1), z = ((k + 0.5) / nz - 0.5) * (d - 0.65);
    if (Math.hypot(x, z) < 0.5) continue;
    const wave = flowers[Math.floor(Math.abs(x) * 1.25 + (k % 2) * 0.4) % 3], y = 0.6 + ((i * 7 + k * 3) % 5) * 0.02;
    if (s.mid) s.ball(x, y - 0.06, z, [0.14, 0.1, 0.12], C.leaf, { seg: 5 });
    s.ball(x, y + 0.07, z, [s.mid ? 0.1 : 0.34, 0.09, s.mid ? 0.1 : 0.3], wave, { seg: 6 });
  }
  s.cyl(0, 0.44, 0, 0.42, 0.1, 0.95, C.leafDark, { seg: 12, bevel: 0.05 });
  s.ball(0, 1.58, 0, 0.3, C.leaf, { seg: 12 });
}
