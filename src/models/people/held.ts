import { accent, C, Glow, lit, metal, primary, type PaintSpec } from '../kit/paint';
import type { Sculpt, V3 } from '../kit/sculpt';
import { trunk } from './cloth';
import { B, joint } from './rig';
import { onChest } from './topKit';

/** How steeply a rod points up while fishing. The fish clip holds it at this angle. */
export const ROD_TILT = 0.6;

/** Where the bowl sits when eating, held to the chest. The clip puts the left hand under it. */
export const BOWL: V3 = [0.07, 0.83, 0.31];

/** While this is set, things that are made for the hand end up there instead. */
let slungBy: ((fn: () => void) => void) | null = null;

/** Builds something that is made for the hand, but hangs it on its owner: `hang` places it, with its grip at the origin. */
export function putAway(build: () => void, hang: (fn: () => void) => void) {
  slungBy = hang;
  try { build(); } finally { slungBy = null; }
}

/** Things in the hand are drawn upright with the grip at the origin, then laid along the fist. */
export function inHand(s: Sculpt, fn: () => void, size = 1) {
  if (slungBy) return slungBy(fn);
  const [x, y, z] = joint(B.held);
  s.bone(B.held, () => s.at(x, y, z, fn, { rx: Math.PI / 2, s: size }));
}

/** Like inHand, for things that stay upright while their owner stands or walks. */
export function asStaff(s: Sculpt, fn: () => void) {
  if (slungBy) return slungBy(fn);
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
  // A blade straight from the fire, held at its cold end.
  tongs: (s) => inHand(s, () => {
    for (const k of [-1, 1]) s.tube([[0.014 * k, -0.14, 0], [0.012 * k, 0.12, 0], [0.026 * k, 0.17, 0], [0.008 * k, 0.24, 0]], 0.009, metal(C.steelDark), { seg: 6, smooth: 8 });
    s.box(0, 0.2, 0, 0.055, 0.46, 0.02, lit(0xff8a30, Glow.always), { bevel: 0.008, taper: [0.55, 1] });
  }),
  ladle: (s) => inHand(s, () => {
    s.tube([[0, -0.08, 0], [0, 0.36, 0], [0, 0.42, 0.02]], 0.011, metal(C.steel), { seg: 7, smooth: 6 });
    s.ball(0, 0.43, 0.03, [0.05, 0.05, 0.035], metal(C.steel), { seg: 10 });
  }),
  cleaver: (s) => inHand(s, () => {
    s.tube([[0, -0.1, 0], [0, 0.07, 0]], 0.02, C.woodDark, { seg: 7 });
    s.at(0, 0.08, 0.035, () => s.box(0, 0, 0, 0.012, 0.27, 0.13, metal(C.steel), { bevel: 0.004 }));
  }, 1.1),
  /** Stands on `Pose.ride`, so that a clip can carry it anywhere: a silver plate with something that steams. */
  dish: (s) => s.bone(B.ride, () => {
    s.lathe(0, 0, 0, [[0, 0], [0.13, 0], [0.225, 0.028], [0.228, 0.036], [0.13, 0.014], [0, 0.014]], metal(C.steel), { seg: s.mid ? 24 : 9 });
    s.ball(0, 0.06, -0.01, [0.125, 0.085, 0.105], { c: 0xc26a24, shine: 0.45 }, { seg: 14, shade: [0.7, 1.12] });
    if (!s.mid) return;
    s.both(() => { s.tube([[0.09, 0.055, 0.02], [0.135, 0.09, 0.07], [0.12, 0.115, 0.1]], [0.036, 0.024, 0.012], { c: 0xb35d1e, shine: 0.45 }, { seg: 8, smooth: 5 }); s.ball(0.122, 0.12, 0.106, 0.021, C.cream, { seg: 7 }); });
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2 + 0.3; s.ball(Math.sin(a) * 0.165, 0.035, Math.cos(a) * 0.165, [0.034, 0.024, 0.034], [C.leaf, C.red, C.yellow][i % 3], { seg: 7 }); }
  }),
  'fishing-rod': (s) => inHand(s, () => rod(s, C.wood, C.woodDark, metal(C.steelDark))),
  // A little bigger than life, so that it reads as a phone from across the street. The screen faces the owner.
  phone: (s) => inHand(s, () => {
    s.box(0, -0.035, 0, 0.15, 0.285, 0.026, C.white, { bevel: 0.012 });
    const screen = (x: number, y: number, w: number, h: number, c: number, z = 0) => s.box(x, y, -0.0125 - z, w, h, 0.004, lit(c, Glow.always), { bevel: 0.001 });
    s.box(0, -0.028, -0.0115, 0.138, 0.271, 0.006, C.ink, { bevel: 0.002 });
    screen(0, -0.012, 0.124, 0.239, 0x9fdcf5);
    // The picture on it: a street with two people having a go at each other, and a red dot for "recording".
    screen(0, -0.012, 0.124, 0.075, 0x8f98a3, 0.001);
    if (s.mid) {
      for (const [x, c] of [[-0.024, C.coral], [0.024, C.teal]] as const) { screen(x, 0.03, 0.026, 0.05, c, 0.002); screen(x * 0.9, 0.083, 0.024, 0.024, C.woodLight, 0.002); }
      screen(0.043, 0.196, 0.016, 0.016, C.red, 0.002);
    }
    // Lenses and the light on the back.
    s.box(0.036, 0.168, 0.015, 0.058, 0.066, 0.012, C.ink, { bevel: 0.005 });
    if (s.mid) for (const y of [0.186, 0.216]) s.at(0.036, y, 0.02, () => s.cyl(0, 0, 0, 0.012, 0.011, 0.007, metal(C.steelDark), { seg: 10 }), { rx: Math.PI / 2 });
    s.ball(-0.022, 0.2, 0.014, [0.013, 0.013, 0.006], lit(0xfff6d8, Glow.always), { seg: 8 });
  }),
  /** A bunch of three on a sprig, bright enough to be seen from the other side of a glade. */
  glowberry: (s) => inHand(s, () => {
    s.tube([[0, -0.07, 0], [0.005, 0.06, 0], [0, 0.17, 0.02]], [0.012, 0.01, 0.007], C.leafDark, { seg: 6, smooth: 4 });
    for (const [x, y, z, r] of [[0, 0.2, 0.03, 0.052], [0.05, 0.13, 0.03, 0.042], [-0.045, 0.12, 0.02, 0.044]]) s.ball(x, y, z, r, lit(0x7af0e0, Glow.always), { seg: 10 });
    if (s.mid) for (const k of [-1, 1]) s.at(0, 0.06, 0, () => s.ball(k * 0.045, 0.01, 0, [0.045, 0.01, 0.022], C.green, { seg: 7 }), { rz: k * 0.5 });
  }),
  /** Spoon in the right hand, bowl in the left. The bowl goes with the chest, so it never spills. */
  bowl: (s) => {
    inHand(s, () => { s.tube([[0, -0.05, 0], [0, 0.13, 0]], 0.009, metal(C.steel), { seg: 6 }); s.ball(0, 0.155, 0.006, [0.026, 0.036, 0.013], metal(C.steel), { seg: 8 }); });
    s.bone(B.chest, () => s.at(...BOWL, () => {
      s.lathe(0, 0, 0, [[0, 0], [0.05, 0], [0.095, 0.045], [0.115, 0.095], [0.1, 0.095], [0.08, 0.075], [0, 0.075]], C.teal, { seg: 14 });
      s.cyl(0, 0.068, 0, 0.092, 0.092, 0.014, 0xc9682f, { seg: 12, bevel: 0.002 });
      if (s.fine) for (const [x, z, c] of [[0.03, 0.02, C.orange], [-0.035, 0.03, C.green], [0, -0.04, C.cream]] as const) s.ball(x, 0.085, z, 0.016, c, { seg: 6 });
    }));
  },
  /** Worn over everything but the feet: the crowd leaves the rest of its owner out. Someone is looking out of the slot. */
  'cardboard-box': (s) => s.bone(B.root, () => s.at(0, 0.17, 0.02, () => {
    const card = 0xc99a62, tape = 0xe6cf9f;
    s.box(0, 0, 0, 0.86, 0.96, 0.8, card, { bevel: 0.012, shade: [0.86, 1.04] });
    // The flaps on top never quite closed.
    s.at(0, 0.955, 0.4, () => s.box(0, 0, -0.2, 0.84, 0.016, 0.4, 0xd6a870, { bevel: 0.004 }), { rx: -0.1 });
    s.at(0, 0.955, -0.4, () => s.box(0, 0, 0.2, 0.84, 0.016, 0.4, 0xd6a870, { bevel: 0.004 }), { rx: 0.17 });
    s.box(0, 0.6, 0.394, 0.5, 0.15, 0.02, 0x2b2022, { bevel: 0.01 });
    s.both(() => { s.ball(0.105, 0.675, 0.4, [0.05, 0.056, 0.016], C.white, { seg: 10 }); if (s.mid) s.ball(0.098, 0.668, 0.413, [0.021, 0.027, 0.008], C.ink, { seg: 8 }); });
    if (!s.mid) return;
    s.box(0, 0.12, 0.396, 0.09, 0.46, 0.014, tape, { bevel: 0.003 });
    s.box(0, 0.05, -0.396, 0.09, 0.88, 0.014, tape, { bevel: 0.003 });
    // This way up, supposedly: the arrows point down.
    s.both(() => s.at(0.3, 0.3, 0.4, () => { s.box(0, -0.02, 0, 0.035, 0.13, 0.008, 0x6b4a35, { bevel: 0.002 }); s.at(0, -0.04, 0, () => s.slab(0, 0, 0, [[-0.055, 0], [0.055, 0], [0, -0.07]], 0.008, 0x6b4a35, { bevel: 0.002 })); }));
    // Wine glass for "fragile", on the sides.
    if (s.fine) s.both(() => s.at(0.431, 0.45, 0, () => { s.cyl(0, 0, 0, 0.06, 0.06, 0.01, 0x6b4a35, { seg: 8, flat: 1 }); s.box(0, 0, 0, 0.006, 0.16, 0.02, 0x6b4a35, { bevel: 0.001 }); s.box(0, 0.14, 0, 0.006, 0.12, 0.1, 0x6b4a35, { bevel: 0.002, taper: [1, 1.35] }); }));
  })),
  /** Over the right shoulder and down on the left hip, so that it is there whatever the hands are doing. */
  'medic-bag': (s) => {
    s.bone(trunk, () => s.tube([[-0.1, 1.05, -0.06], [-0.115, 1.052, 0.03], onChest(-0.09, 0.95, 0.014), onChest(0, 0.82, 0.016), onChest(0.1, 0.7, 0.016), [0.2, 0.57, 0.02], [0.12, 0.68, -0.135], [0, 0.84, -0.155], [-0.08, 0.98, -0.155]], 0.019, C.white, { seg: 6, smooth: 26, flat: 0.6, closed: true }));
    s.bone(B.hips, () => s.at(0.255, 0.5, -0.02, () => {
      s.box(0, -0.11, 0, 0.12, 0.21, 0.29, C.teal, { bevel: 0.03 });
      s.box(0.008, 0.045, 0, 0.124, 0.07, 0.3, 0x3fa9a5, { bevel: 0.022 });
      // A white cross on green, for everybody to see.
      s.box(0.066, -0.075, 0, 0.012, 0.125, 0.042, C.white, { bevel: 0.004 });
      s.box(0.066, -0.034, 0, 0.012, 0.042, 0.125, C.white, { bevel: 0.004 });
    }, { rz: -0.12 }));
  },
  /** 0.16 m high, along z, on the `ride` bone: under the feet in clips that ride it, and under the arm in all others. The deck has the paint's colour. */
  skateboard: (s) => s.bone(B.ride, () => {
    // Both ends curl up.
    const deck: V3[] = [[0, 0.225, -0.47], [0, 0.145, -0.35], [0, 0.135, -0.2], [0, 0.135, 0.2], [0, 0.145, 0.35], [0, 0.225, 0.47]];
    s.tube(deck, 0.125, accent(), { seg: s.mid ? 12 : 6, smooth: s.mid ? 16 : 5, flat: 0.2, caps: 'round' });
    if (s.mid) s.tube(deck.map(([x, y, z]): V3 => [x, y + 0.018, z * 0.97]), 0.108, C.ink, { seg: 10, smooth: 14, flat: 0.1, caps: 'round' });
    for (const z of [-0.27, 0.27]) {
      if (s.mid) s.box(0, 0.05, z, 0.15, 0.07, 0.05, metal(C.steelDark), { bevel: 0.01 });
      for (const x of [-0.105, 0.105]) s.at(x, 0.05, z, () => s.cyl(0, -0.025, 0, 0.05, 0.05, 0.05, C.cream, { seg: s.mid ? 12 : 5 }), { rz: Math.PI / 2 });
    }
  }),
  /** A paint gun, and the mask that goes with it, both in the colour of the team. */
  'paint-gun': (s) => {
    inHand(s, () => {
      // Its barrel runs along +y, and what is on top of it is at -z.
      s.tube([[0, -0.12, -0.075], [0, 0.2, -0.075]], 0.045, primary(0.9), { seg: 10, caps: 'flat' });
      s.tube([[0, 0.18, -0.075], [0, 0.52, -0.075]], 0.022, C.ink, { seg: 8, caps: 'flat' });
      s.tube([[0, -0.02, -0.06], [0, -0.05, 0.06]], 0.026, C.ink, { seg: 7 });
      // The hopper full of balls on top, and the air bottle behind.
      s.ball(0, 0.05, -0.2, [0.075, 0.115, 0.075], C.ink, { seg: 12 });
      if (s.mid) s.ball(0, 0.05, -0.262, [0.05, 0.08, 0.025], primary(), { seg: 10 });
      s.tube([[0, -0.15, -0.03], [0, -0.34, 0.03]], 0.05, metal(C.steel), { seg: 10 });
    }, 1.12);
    s.bone(B.head, () => {
      // Over the whole face, with one wide window.
      s.ball(0, 1.33, 0.075, [0.268, 0.21, 0.235], primary(0.82), { seg: 18 });
      s.ball(0, 1.4, 0.09, [0.262, 0.098, 0.236], { c: 0x27313d, shine: 0.9 }, { seg: 18 });
      if (s.mid) for (const y of [1.21, 1.25]) for (const x of [-0.07, 0, 0.07]) s.ball(x, y, 0.29 - Math.abs(x) * 0.2, [0.021, 0.012, 0.02], C.ink, { seg: 6 });
      s.lathe(0, 0, 0, [[0.27, 1.385], [0.298, 1.39], [0.298, 1.425], [0.27, 1.43]], C.ink, { seg: 22 });
    });
  },
  /** Out: the mask is up on the forehead, and somebody else's colour is all over the shirt. */
  'paint-splat': (s) => {
    s.bone(B.head, () => {
      s.ball(0, 1.585, 0.12, [0.235, 0.105, 0.19], primary(0.82), { seg: 16 });
      s.ball(0, 1.615, 0.15, [0.215, 0.066, 0.18], { c: 0x27313d, shine: 0.9 }, { seg: 14 });
    });
    s.bone(trunk, () => {
      const blot = (x: number, y: number, r: number) => { const p = onChest(x, y, 0.008); s.ball(p[0], p[1], p[2], [r, r, 0.028], accent(), { seg: 10 }); };
      blot(0.02, 0.92, 0.105);
      for (const [x, y, r] of [[-0.1, 0.97, 0.04], [0.12, 0.86, 0.045], [-0.05, 0.8, 0.035], [0.1, 1.0, 0.03], [0.03, 0.76, 0.028]] as const) blot(x, y, r);
      for (const [x, y, r] of [[0, 0.93, 0.08], [0.08, 0.84, 0.04]] as const) s.ball(x, y, -0.15, [r, r, 0.03], accent(), { seg: 9 });
    });
    // A drop on the shoulder and one on the cheek.
    s.bone(B.head, () => s.ball(0.13, 1.29, 0.225, [0.045, 0.04, 0.03], accent(), { seg: 8 }));
  },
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
    s.tube([TIP, at(2.95)], 0.0035, C.white, { seg: 4 });
    s.ball(...at(2.95), 0.036, C.red, { seg: 8 });
    s.ball(...at(2.92), 0.033, C.white, { seg: 8 });
  });
}
