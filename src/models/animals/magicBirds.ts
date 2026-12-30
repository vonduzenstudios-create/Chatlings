import { C, darker, Glow, metal, primary, secondary, Slot, type Paint } from '../kit/paint';
import type {  } from '../kit/sculpt';
import type { Pelt } from './pelt';
import { bigger, coat, flame, glowing, INK, magic, mark, spike, stare } from './magicKit';
import { bird, F } from './rig';
import { birdLegs, folded, neckTo, wings } from './shapes';

/** The magic creatures of the Wilds that go on two legs. */

const FACE = { eyes: F.eyes, head: F.head };

/** Her eggs come hard-boiled. */
export const KINDLEHEN_RIG = bird({ body: [0, 0.36, 0], neck: [0, 0.46, 0.13], head: [0, 0.6, 0.17], wing: [0.2, 0.44, 0.06], tip: [0.4, 0.44, 0.03], tail: [0, 0.46, -0.2], eyes: [0, 0.66, 0.25], hip: [0.1, 0.2, 0], knee: 0.12, ankle: 0.02, fold: [0.23, 0.38, 0] });
export function kindlehen(s: Pelt) {
  s.bone(F.body, () => {
    // As round as a kettle, and as warm.
    s.ball(0, 0.35, -0.01, [0.24, 0.215, 0.26], coat, { seg: 18, shade: [0.72, 1.05], bend: (x, y, z) => [x * (1 - Math.max(0, -z) * 0.9), y + z * z * 0.8, z] });
    s.ball(0, 0.35, 0.12, [0.17, 0.165, 0.15], mark, { seg: 13 });
    if (s.mid) for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.26, row = i % 2; s.ball(Math.sin(a) * 0.168, 0.33 + row * 0.07, 0.125 + Math.cos(a) * 0.148, [0.026, 0.034, 0.012], glowing(), { seg: 6 }); }
  });
  s.bone(F.tail, () => {
    // Tail feathers, on fire at the ends.
    for (const [a, l] of s.mid ? [[-0.85, 0.24], [-0.42, 0.31], [0, 0.35], [0.42, 0.31], [0.85, 0.24]] : [[-0.6, 0.27], [0, 0.35], [0.6, 0.27]]) s.at(0, 0.45, -0.19, () => { s.ball(0, l * 0.4, 0, [0.036, l * 0.45, 0.03], coat, { seg: 8 }); flame(s, [0, l * 0.62, 0], l * 0.62, 0.052, -0.25); }, { rx: -0.6, rz: a });
  });
  s.bone(neckTo(0.5, 0.62), () => s.tube([[0, 0.42, 0.1], [0, 0.54, 0.155], [0, 0.66, 0.17]], [0.17, 0.12, 0.105], coat, { seg: 13, smooth: 6 }));
  s.bone(F.head, () => {
    s.ball(0, 0.66, 0.175, [0.13, 0.125, 0.125], coat, { seg: 16 });
    // The comb is a campfire.
    for (const [z, h, r] of [[0.23, 0.13, 0.035], [0.17, 0.2, 0.045], [0.1, 0.15, 0.038]]) flame(s, [0, 0.755 - Math.abs(z - 0.17) * 0.3, z], h, r, -0.45);
    s.at(0, 0.635, 0.28, () => s.cyl(0, 0, 0, 0.055, 0.008, 0.11, C.orange, { seg: 9, bevel: 0.008 }), { rx: Math.PI / 2 + 0.2 });
    s.at(0, 0.615, 0.275, () => s.cyl(0, 0, 0, 0.04, 0.008, 0.07, darker(C.orange, 0.18), { seg: 8, bevel: 0.006 }), { rx: Math.PI / 2 + 0.42 });
    s.both(() => s.ball(0.024, 0.555, 0.275, [0.026, 0.052, 0.02], glowing(0.9), { seg: 8 }));
  });
  stare(s, FACE, [0.075, 0.69, 0.255], 0.044, 0.55, { iris: 0x3a2430, lid: primary(0.75), sleepy: 0.24, cross: 0.35 });
  folded(s, [0.222, 0.375, -0.02], [0.05, 0.12, 0.17], primary(0.84), 0.15, () => { if (s.mid) for (const z of [-0.12, -0.07]) s.ball(0.012, -0.04 - z * 0.3, z - 0.03, [0.034, 0.03, 0.06], glowing(0.95), { seg: 7 }); });
  wings(s, KINDLEHEN_RIG, { root: [0.18, 0.44, 0.08], length: 0.42, chord: 0.26, paint: coat, end: glowing() });
  birdLegs(s, KINDLEHEN_RIG, 0.022, 0.1, C.orange);
}

/** All legs, no brakes. */
export const SCOOTRICH_RIG = bird({ body: [0, 0.88, 0], neck: [0, 0.98, 0.17], head: [0, 1.36, 0.28], wing: [0.17, 0.95, 0.08], tip: [0.36, 0.95, 0.04], tail: [0, 0.98, -0.22], eyes: [0, 1.48, 0.36], hip: [0.1, 0.72, -0.01], knee: 0.4, ankle: 0.035, fold: [0.2, 0.92, 0] });
export function scootrich(s: Pelt) {
  const feather = (x: number, y: number, z: number, r: number, i: number, paint: Paint = primary(0.86 + (i % 3) * 0.1)) => s.blob(x, y, z, [r, r * 0.8, r * 1.2], paint, { seed: i, detail: 1, lumps: 0.24 });
  s.bone(F.body, () => {
    s.ball(0, 0.91, -0.02, [0.2, 0.185, 0.265], coat, { seg: 16, shade: [0.72, 1.05] });
    if (s.mid) for (let i = 0; i < 12; i++) { const a = i * 2.4; feather(Math.sin(a) * 0.12, 0.96 + Math.cos(a * 1.3) * 0.06, -0.16 + (i / 11) * 0.27, 0.105, i); }
    s.both(() => s.ball(0.1, 0.78, -0.01, [0.09, 0.12, 0.1], coat, { seg: 10 }));
  });
  s.bone(F.tail, () => { for (let i = 0; i < (s.mid ? 7 : 3); i++) { const a = i * 2.4; feather(Math.sin(a) * 0.07, 1.04 + Math.cos(a) * 0.06, -0.3 - (i % 3) * 0.03, 0.085, i + 30, mark); } });
  const pink = secondary(0.92);
  s.bone(neckTo(1.02, 1.32), () => {
    s.tube([[0, 0.94, 0.14], [0, 1.03, 0.25], [0, 1.18, 0.25], [0, 1.32, 0.25], [0, 1.42, 0.28]], [0.1, 0.062, 0.048, 0.046, 0.055], pink, { seg: 11, smooth: 11 });
    // Its racing scarf.
    s.at(0, 1.05, 0.25, () => s.lathe(0, 0, 0, [[0.06, -0.04], [0.088, -0.018], [0.09, 0.02], [0.06, 0.045]], magic, { seg: 13, smooth: true }), { rx: -0.1 });
  });
  s.bone(F.neck, () => s.at(0.03, 1.05, 0.17, () => { for (const [rz, l] of [[0.16, 0.42], [-0.1, 0.33]]) s.at(0, 0, 0, () => s.cloth(6, 1, (u, v) => [(v - 0.5) * (0.07 + u * 0.05), Math.sin(u * 7) * 0.025 * u - u * 0.05, -u * l], magic), { ry: rz }); }));
  bigger(s, [0, 1.4, 0.27], 1.55, () => {
    s.bone(F.head, () => {
      s.ball(0, 1.455, 0.29, [0.11, 0.095, 0.115], pink, { seg: 15 });
      // A beak like a duck that has been to the dentist.
      s.ball(0, 1.425, 0.42, [0.066, 0.026, 0.1], C.orange, { seg: 12 });
      s.ball(0, 1.402, 0.405, [0.056, 0.018, 0.085], darker(C.orange, 0.18), { seg: 10 });
      // Hair in the wind, and goggles pushed up on the forehead.
      if (s.mid) for (const [x, l, t] of [[-0.025, 0.15, -0.9], [0.02, 0.19, -1.05], [0, 0.13, -0.6], [0.035, 0.12, -1.3]]) s.at(x, 1.54, 0.25, () => s.tube([[0, 0, 0], [0, l * 0.6, 0.02], [0, l, -0.02]], [0.014, 0.012, 0.002], coat, { seg: 5 }), { rx: t });
      s.at(0, 1.525, 0.32, () => { s.both(() => { s.at(0.044, 0, 0.012, () => { s.lathe(0, 0, 0, [[0.03, -0.014], [0.046, -0.01], [0.046, 0.016], [0.034, 0.02]], metal(0xb98a45, 0.6), { seg: 12 }); s.ball(0, 0.006, 0, [0.035, 0.012, 0.035], { c: 0x9fe0ec, shine: 0.9 }, { seg: 10 }); }, { rx: Math.PI / 2 - 0.55 }); }); }, {});
      if (s.mid) s.at(0, 1.515, 0.275, () => s.lathe(0, 0, 0, [[0.094, -0.012], [0.102, 0], [0.094, 0.012]], 0x5a3f33, { seg: 14 }), { rx: -0.35 });
    });
    // Eyes that take up most of the room.
    stare(s, FACE, [0.073, 1.472, 0.355], 0.058, 0.55, { iris: 0x7a4a2a, lid: secondary(0.8), sleepy: 0.18 });
  });
  folded(s, [0.185, 0.92, -0.03], [0.05, 0.1, 0.19], mark, 0.14, () => { if (s.mid) for (let i = 0; i < 3; i++) s.blob(0.01, -0.02, -0.08 - i * 0.045, [0.045, 0.07, 0.07], secondary(0.94 + i * 0.05), { seed: i, detail: 1, lumps: 0.22 }); });
  wings(s, SCOOTRICH_RIG, { root: [0.16, 0.95, 0.08], length: 0.42, chord: 0.26, paint: coat, end: mark });
  birdLegs(s, SCOOTRICH_RIG, 0.026, 0.13, pink);
  // Knobbly knees, and running shoes would be cheating.
  for (const { bone } of SCOOTRICH_RIG.legs) s.bone(bone + 1, () => { const [x, y, z] = SCOOTRICH_RIG.joints[bone + 1].at; s.ball(x, y, z, [0.045, 0.05, 0.045], pink, { seg: 9 }); });
}

/** Turns its head all the way round, then keeps going. */
export const PRISMOWL_RIG = bird({ body: [0, 0.4, 0], neck: [0, 0.62, 0.02], head: [0, 0.68, 0.03], wing: [0.23, 0.55, 0.04], tip: [0.52, 0.55, 0.02], tail: [0, 0.3, -0.2], eyes: [0, 0.77, 0.2], hip: [0.11, 0.17, 0.02], knee: 0.1, ankle: 0.025, fold: [0.26, 0.42, 0] });
export function prismowl(s: Pelt) {
  const crystal: Paint = { c: 0xffffff, slot: Slot.accent, glow: Glow.ice, shine: 0.7 };
  s.bone(F.body, () => {
    s.ball(0, 0.38, -0.01, [0.265, 0.29, 0.25], coat, { seg: 18, shade: [0.7, 1.05] });
    s.ball(0, 0.37, 0.075, [0.2, 0.235, 0.19], mark, { seg: 15 });
    // Feathers in rows, like slates, some of them glass.
    if (s.mid) for (const [row, y] of [0.5, 0.42, 0.34, 0.26].entries()) for (let i = 0; i < 5; i++) { const a = (i - 2 + (row % 2) * 0.5) * 0.36, w = Math.sqrt(1 - ((y - 0.37) / 0.245) ** 2); s.at(Math.sin(a) * 0.2 * w, y, 0.075 + Math.cos(a) * 0.19 * w, () => s.slab(0, 0, 0.004, [[-0.032, 0.03], [0.032, 0.03], [0.028, -0.014], [0, -0.04], [-0.028, -0.014]], 0.014, (i * 3 + row * 2) % 5 === 0 ? crystal : secondary(row % 2 ? 0.86 : 0.94), { bevel: 0.004 }), { ry: a, rx: 0.2 }); }
  });
  s.bone(F.tail, () => { for (const a of [-0.3, 0, 0.3]) s.at(0, 0.3, -0.2, () => s.ball(0, -0.07, -0.05, [0.045, 0.13, 0.02], a ? coat : crystal, { seg: 8 }), { rx: 0.75, rz: a }); });
  s.bone(F.head, () => {
    s.ball(0, 0.75, 0.03, [0.265, 0.2, 0.215], coat, { seg: 20, pow: 2.3, shade: [0.86, 1.05] });
    // Every eye is half a geode.
    s.both(() => s.at(0.108, 0.765, 0.2, () => {
      s.at(0, 0, 0, () => {
        s.lathe(0, 0, 0, [[0.06, 0.03], [0.108, 0.034], [0.128, 0.012], [0.118, -0.035]], mark, { seg: s.mid ? 11 : 9 });
        if (s.mid) { let i = 0; for (let k = 0; k < 11; k++) { const a = (k / 11) * Math.PI * 2; spike(s, [Math.sin(a) * 0.098, 0.022, Math.cos(a) * 0.098], [Math.sin(a) * 0.07, 0.055 + (i++ % 2) * 0.01, Math.cos(a) * 0.07], 0.024, crystal, 5); } }
      }, { rx: Math.PI / 2 });
    }, { ry: 0.3 }));
    s.at(0, 0.7, 0.245, () => { s.tube([[0, 0.03, -0.02], [0, 0, 0.045], [0, -0.06, 0.05]], [0.036, 0.03, 0.004], metal(0xe0b04a, 0.6), { seg: 8, smooth: 5 }); });
    // Tufts of crystal, and one on the forehead.
    s.both(() => { spike(s, [0.15, 0.9, 0.05], [0.27, 1.08, -0.01], 0.058, crystal, 6); spike(s, [0.2, 0.87, 0.02], [0.33, 0.97, -0.03], 0.04, crystal, 6); });
    s.at(0, 0.87, 0.19, () => s.slab(0, 0, 0, [[0, 0.055], [0.03, 0], [0, -0.055], [-0.03, 0]], 0.04, crystal, { bevel: 0.015 }), { rx: -0.5 });
  });
  s.bone(F.eyes, () => s.both(() => s.at(0.108, 0.765, 0.21, () => {
    s.ball(0, 0, 0.012, [0.068, 0.07, 0.04], glowing(), { seg: 14 });
    s.ball(-0.006, 0, 0.034, [0.034, 0.037, 0.024], INK, { seg: 10 });
    if (s.mid) s.ball(-0.018, 0.02, 0.054, [0.012, 0.012, 0.006], C.white, { seg: 6 });
  }, { ry: 0.3 })));
  folded(s, [0.262, 0.4, -0.02], [0.05, 0.21, 0.165], primary(0.84), 0.1, () => { if (s.mid) for (const [y, z] of [[-0.12, -0.03], [-0.16, -0.08], [-0.07, -0.09]] as const) s.at(0.026, y, z, () => s.slab(0, 0, 0, [[-0.03, 0.05], [0.03, 0.05], [0, -0.06]], 0.03, crystal, { bevel: 0.006 }), { ry: Math.PI / 2 }); });
  wings(s, PRISMOWL_RIG, { root: [0.21, 0.55, 0.08], length: 0.62, chord: 0.36, paint: coat, end: crystal });
  birdLegs(s, PRISMOWL_RIG, 0.028, 0.105, metal(0xe0b04a, 0.4));
}
