import { C, metal, type PaintSpec } from '../kit/paint';
import type { Sculpt, V3 } from '../kit/sculpt';
import { B, joint } from './rig';

/** How steeply a rod points up while fishing. The fish clip holds it at this angle. */
export const ROD_TILT = 0.6;

/** Things in the hand are drawn upright with the grip at the origin, then laid along the fist. */
export function inHand(s: Sculpt, fn: () => void, size = 1) {
  const [x, y, z] = joint(B.held);
  s.bone(B.held, () => s.at(x, y, z, fn, { rx: Math.PI / 2, s: size }));
}

/** Like inHand, for things that stay upright while their owner stands or walks. */
export function asStaff(s: Sculpt, fn: () => void) {
  const [x, y, z] = joint(B.staff);
  s.bone(B.staff, () => s.at(x, y, z, fn, { rx: Math.PI / 2 }));
}

/** Tools that an activity needs, whatever its owner holds the rest of the time. */
export const TOOLS = {
  hammer: (s) => inHand(s, () => {
    s.tube([[0, -0.12, 0], [0, 0.3, 0]], [0.019, 0.016], C.woodLight, { seg: 8 });
    s.at(0, 0.3, 0, () => { s.box(0, 0, 0.03, 0.062, 0.062, 0.1, metal(C.steelDark), { centre: true, bevel: 0.012 }); s.box(0, 0, -0.06, 0.05, 0.03, 0.09, metal(C.steelDark), { centre: true, bevel: 0.008 }); });
  }),
  'wood-axe': (s) => inHand(s, () => {
    s.tube([[0, -0.32, 0.01], [0, 0.1, 0], [0, 0.44, 0.012]], [0.022, 0.017, 0.018], C.woodLight, { seg: 8, smooth: 6 });
    s.at(0, 0.39, 0, () => s.slab(0, 0, 0, [[0.03, 0.035], [-0.05, 0.035], [-0.15, 0.085], [-0.165, 0], [-0.15, -0.085], [-0.05, -0.035], [0.03, -0.035]], 0.036, metal(C.steel), { bevel: 0.012 }), { ry: Math.PI / 2 });
  }),
  pickaxe: (s) => inHand(s, () => {
    s.tube([[0, -0.32, 0], [0, 0.46, 0]], [0.021, 0.018], C.woodLight, { seg: 8 });
    s.tube([[0, 0.33, 0.27], [0, 0.42, 0.12], [0, 0.44, 0], [0, 0.42, -0.12], [0, 0.33, -0.27]], [0.004, 0.024, 0.031, 0.024, 0.004], metal(C.steelDark), { seg: 7, smooth: 12 });
  }),
  ladle: (s) => inHand(s, () => {
    s.tube([[0, -0.08, 0], [0, 0.36, 0], [0, 0.42, 0.02]], 0.011, metal(C.steel), { seg: 7, smooth: 6 });
    s.ball(0, 0.43, 0.03, [0.05, 0.05, 0.035], metal(C.steel), { seg: 10 });
  }),
  'fishing-rod': (s) => inHand(s, () => rod(s, C.wood, C.woodDark, metal(C.steelDark))),
  crate: (s) => s.bone(B.chest, () => s.at(0, 0.74, 0.4, () => {
    s.box(0, 0, 0, 0.46, 0.34, 0.36, C.woodLight, { bevel: 0.015, shade: [0.85, 1] });
    if (!s.mid) return;
    for (const y of [0, 0.28]) s.box(0, y, 0, 0.49, 0.06, 0.39, C.wood, { bevel: 0.012 });
    for (const x of [-0.21, 0.21]) for (const z of [-0.16, 0.16]) s.box(x, 0, z, 0.06, 0.34, 0.06, C.wood, { bevel: 0.012 });
    if (s.fine) for (let i = 0; i < 5; i++) s.ball(-0.14 + i * 0.07, 0.33, (i % 2) * 0.1 - 0.05, 0.055, [C.red, C.orange, C.green][i % 3], { seg: 8 });
  })),
} satisfies Record<string, (s: Sculpt) => void>;

const TIP: V3 = [0, 1.95, 0.14];

/** Rod with a bend and a reel. In the hand, +z here is the underside. */
export function rod(s: Sculpt, wood: number, grip: number, reel: ReturnType<typeof metal>, special?: PaintSpec) {
  s.tube([[0, -0.22, 0], [0, 0.16, 0]], [0.021, 0.018], grip, { seg: 8 });
  s.tube([[0, 0.16, 0], [0, 0.8, 0], [0, 1.45, 0.035], TIP], [0.014, 0.011, 0.008, 0.004], special ?? wood, { seg: 6, smooth: 8 });
  if (!s.mid) return;
  s.at(0, 0.1, 0.045, () => s.cyl(0, -0.022, 0, 0.034, 0.034, 0.044, reel, { seg: 12 }), { rz: Math.PI / 2 });
  s.tube([[0.03, 0.1, 0.045], [0.05, 0.1, 0.045], [0.05, 0.13, 0.06]], 0.006, reel, { seg: 5 });
  if (s.fine) for (const [y, z] of [[0.6, 0.008], [1.1, 0.02], [1.6, 0.06]]) s.tube([[0, y, z], [0, y + 0.012, z + 0.022], [0, y + 0.024, z]], 0.003, reel, { seg: 4 });
}

/** The line and float, shown only while fishing. Slanted so that it hangs straight down in that pose. */
export function fishingLine(s: Sculpt) {
  inHand(s, () => {
    const at = (l: number): V3 => [0, TIP[1] - Math.sin(ROD_TILT) * l, TIP[2] + Math.cos(ROD_TILT) * l];
    s.tube([TIP, at(2.5)], 0.0035, C.white, { seg: 4 });
    s.ball(...at(2.5), 0.036, C.red, { seg: 8 });
    s.ball(...at(2.47), 0.033, C.white, { seg: 8 });
  });
}
