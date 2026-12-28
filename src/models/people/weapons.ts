import { C, darker, lit, metal, pulse, type Paint } from '../kit/paint';
import type { Sculpt, V2, V3 } from '../kit/sculpt';
import { gem, star } from './hatKit';
import { asStaff, inHand as inFist, rod } from './held';

/** Weapons are drawn a little larger than life so they read from the street. */
const inHand = (s: Sculpt, fn: () => void) => inFist(s, fn, 1.22);

/** A flat shape whose edge faces down when held out in front. The outline's x is towards the sky. */
const blade = (s: Sculpt, y: number, outline: V2[], depth: number, paint: Paint, bevel = depth * 0.42) => s.at(0, y, 0, () => s.slab(0, 0, 0, outline, depth, paint, { bevel }), { ry: Math.PI / 2 });
const grip = (s: Sculpt, y0: number, y1: number, r: number, paint: Paint) => s.tube([[0, y0, 0], [0, y1, 0]], r, paint, { seg: 9 });
/** Shaft of a staff, from the ground (0.53 below the hand) up to `top`. */
const shaft = (s: Sculpt, top: number, r: number, paint: Paint) => s.tube([[0, -0.52, 0], [0, top, 0]], [r * 0.9, r], paint, { seg: 9 });

/** Everything people carry as loot. Swords and hammers use inHand, tall things use asStaff. */
export const WEAPONS = {
  'walking-stick': (s) => asStaff(s, () => {
    s.tube([[0.01, -0.52, 0], [-0.008, -0.2, 0.006], [0.01, 0.1, -0.006], [-0.006, 0.36, 0.004], [0.012, 0.46, 0.0]], [0.014, 0.017, 0.018, 0.022, 0.034], C.woodDark, { seg: 8, smooth: 12 });
    if (s.mid) { s.tube([[0.004, 0.2, 0], [0.04, 0.27, 0.01]], [0.012, 0.006], C.woodDark, { seg: 6 }); s.ball(0.05, 0.285, 0.012, [0.02, 0.012, 0.014], C.leaf, { seg: 7 }); }
  }),
  'wooden-sword': (s) => inHand(s, () => {
    grip(s, -0.08, 0.07, 0.017, 0x7a4a2c);
    s.box(0, 0.075, 0, 0.034, 0.032, 0.17, C.wood, { bevel: 0.01 });
    blade(s, 0.1, [[-0.034, 0], [0.034, 0], [0.032, 0.44], [0, 0.52], [-0.032, 0.44]], 0.026, C.woodLight);
    if (s.fine) { s.ball(0, -0.09, 0, 0.022, C.wood, { seg: 8 }); for (const y of [-0.05, -0.015, 0.02, 0.055]) s.lathe(0, y, 0, [[0.014, 0], [0.02, 0.002], [0.02, 0.012], [0.014, 0.014]], C.cream, { seg: 9 }); }
  }),
  'frying-pan': (s) => inHand(s, () => {
    grip(s, -0.09, 0.2, 0.017, 0x3a2a24);
    s.at(0, 0.34, 0.012, () => {
      s.lathe(0, 0, 0, [[0, 0], [0.12, 0], [0.152, 0.05], [0.144, 0.052], [0.115, 0.012], [0, 0.012]], metal(0x3c424c, 0.5), { seg: 20 });
      // Breakfast.
      if (s.mid) { s.blob(0.02, 0.016, 0.01, [0.07, 0.008, 0.062], C.white, { lumps: 0.16, seed: 3 }); s.ball(0.022, 0.022, 0.006, [0.026, 0.017, 0.026], C.yellow, { seg: 10 }); }
    }, { rx: -Math.PI / 2 });
  }),
  'butterfly-net': (s) => asStaff(s, () => {
    s.tube([[0, -0.4, 0], [0, 0.95, 0]], [0.015, 0.012], C.woodLight, { seg: 8 });
    s.tube(Array.from({ length: 16 }, (_, i): V3 => { const a = (i / 16) * Math.PI * 2; return [Math.sin(a) * 0.15, 1.1 - Math.cos(a) * 0.15, 0]; }), 0.0095, metal(C.steel), { closed: true, seg: 6 });
    s.cloth(16, 6, (u, v) => { const a = u * Math.PI * 2, r = 0.148 * (1 - v ** 2.2 * 0.96); return [Math.sin(a) * r, 1.1 - Math.cos(a) * r - v * v * 0.14, -v * 0.32]; }, 0xcfe8dd, { closed: true });
  }),
  // In the hand, -z here is the side towards the sky.
  slingshot: (s) => inHand(s, () => {
    s.tube([[0, 0, 0.12], [0, 0, -0.07]], [0.019, 0.022], C.wood, { seg: 9 });
    s.both(() => s.tube([[0, 0, -0.06], [0.055, 0, -0.12], [0.085, 0, -0.2], [0.08, 0, -0.27]], [0.022, 0.02, 0.018, 0.017], C.wood, { seg: 8, smooth: 9 }));
    if (s.fine) s.tube([[0, 0, 0.09], [0, 0, 0.01]], 0.0245, 0x8e2f3a, { seg: 9 });
    s.both(() => { s.tube([[0.08, 0, -0.245], [0.05, -0.1, -0.24], [0.02, -0.17, -0.23]], 0.0075, 0x8a4038, { seg: 5, smooth: 6 }); s.ball(0.08, 0, -0.245, 0.0215, 0x8a4038, { seg: 7 }); });
    s.ball(0, -0.175, -0.23, [0.032, 0.012, 0.024], 0x5a3b2a, { seg: 8 });
  }),
  umbrella: (s) => asStaff(s, () => {
    s.tube([[0, -0.14, 0.05], [0, -0.17, 0.024], [0, -0.14, 0], [0, 0, 0], [0, 1.38, 0]], [0.014, 0.014, 0.013, 0.012, 0.009], 0x6b4a30, { seg: 8 });
    const cs = [0xd9483b, C.white];
    for (let i = 0; i < 8; i++) s.cloth(4, 5, (u, v) => { const a = ((i + u) / 8) * Math.PI * 2, sag = Math.sin(u * Math.PI), r = 0.56 * Math.sin(v * 1.25) / Math.sin(1.25) * (1 - sag * 0.045 * v); return [Math.sin(a) * r, 1.38 - (1 - Math.cos(v * 1.25)) * 0.33 + sag * 0.03 * v * v, Math.cos(a) * r]; }, cs[i % 2], { back: darker(cs[i % 2], 0.22) });
    s.cyl(0, 1.37, 0, 0.012, 0.005, 0.07, metal(C.steel), { seg: 7 });
    if (s.fine) for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; s.tube([[0, 1.12, 0], [Math.sin(a) * 0.3, 1.318, Math.cos(a) * 0.3]], 0.004, metal(C.steel), { seg: 4 }); s.ball(Math.sin(a) * 0.56, 1.152, Math.cos(a) * 0.56, 0.01, metal(C.steel), { seg: 5 }); }
  }),
  lantern: (s) => asStaff(s, () => s.at(0, -0.045, 0, () => {
    const iron = metal(0x3f4652, 0.5);
    s.tube([[-0.05, -0.075, 0], [-0.045, 0.02, 0], [0, 0.05, 0], [0.045, 0.02, 0], [0.05, -0.075, 0]], 0.0075, iron, { seg: 6, smooth: 10 });
    s.cyl(0, -0.105, 0, 0.072, 0.03, 0.045, iron, { seg: 8 });
    s.cyl(0, -0.225, 0, 0.05, 0.05, 0.122, lit(0xffd98c, 3), { seg: 8, bevel: 0.004 });
    s.cyl(0, -0.255, 0, 0.066, 0.062, 0.034, iron, { seg: 8 });
    if (s.mid) for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; s.tube([[Math.sin(a) * 0.056, -0.23, Math.cos(a) * 0.056], [Math.sin(a) * 0.056, -0.1, Math.cos(a) * 0.056]], 0.0075, iron, { seg: 5 }); }
  })),
  'iron-sword': (s) => inHand(s, () => {
    grip(s, -0.09, 0.07, 0.017, 0x5a3b2a);
    s.ball(0, -0.105, 0, 0.026, metal(C.brass), { seg: 9 });
    s.box(0, 0.068, 0, 0.034, 0.03, 0.21, metal(C.brass), { bevel: 0.01 });
    blade(s, 0.095, [[-0.037, 0], [0.037, 0], [0.032, 0.5], [0, 0.61], [-0.032, 0.5]], 0.02, metal(0xc9d2dc, 0.85));
    if (s.mid) blade(s, 0.1, [[-0.009, 0], [0.009, 0], [0.006, 0.43], [-0.006, 0.43]], 0.0225, metal(C.steelDark, 0.6), 0.002);
  }),
  spear: (s) => asStaff(s, () => {
    shaft(s, 1.12, 0.0165, C.wood);
    s.slab(0, 1.12, 0, [[-0.018, -0.02], [-0.058, 0.07], [-0.03, 0.17], [0, 0.27], [0.03, 0.17], [0.058, 0.07], [0.018, -0.02]], 0.024, metal(C.steel, 0.8), { bevel: 0.01 });
    if (s.mid) { s.cyl(0, 1.05, 0, 0.024, 0.024, 0.075, 0xc7503f, { seg: 9, bevel: 0.006 }); for (const k of [-1, 1]) s.cloth(1, 3, (u, v) => [k * (0.02 + v * 0.03) + (u - 0.5) * 0.02, 1.06 - v * 0.16, 0.01 * Math.sin(v * 5)], 0xc7503f); }
  }),
  bow: (s) => inHand(s, () => {
    const tip: V3 = [0, -0.17, 0.6];
    for (const k of [-1, 1]) {
      const at = (y: number, z: number): V3 => [0, y, z * k];
      s.tube([at(0.012, 0.04), at(0.03, 0.2), at(-0.02, 0.38), at(-0.12, 0.53), at(-0.17, 0.6), at(-0.15, 0.66)], [0.023, 0.021, 0.018, 0.014, 0.01, 0.007], C.wood, { seg: 8, smooth: 14, flat: 1.25 });
      if (s.mid) s.tube([at(0.028, 0.13), at(0.031, 0.17)], 0.0245, 0xc7503f, { seg: 8 });
      s.tube([[0, tip[1], tip[2] * k], [0, -0.165, 0]], 0.0035, C.cream, { seg: 4 });
    }
    s.tube([[0, 0.01, -0.07], [0, 0.01, 0.07]], 0.027, 0x5a3b2a, { seg: 9 });
  }),
  'rubber-chicken': (s) => inHand(s, () => {
    const c = 0xf5d25a, r = C.red;
    // Held by the feet, naturally.
    for (const k of [-1, 1]) { s.tube([[k * 0.012, -0.05, 0], [k * 0.022, 0.09, 0], [k * 0.032, 0.17, 0]], [0.01, 0.01, 0.024], C.orange, { seg: 6 }); if (s.fine) for (let i = -1; i <= 1; i++) s.tube([[k * 0.012, -0.05, 0], [k * 0.012 + i * 0.022, -0.1, 0.012]], [0.008, 0.004], C.orange, { seg: 5 }); }
    s.tube([[0, 0.14, 0], [0, 0.24, 0.012], [0, 0.35, 0.004], [0, 0.45, 0.02], [0, 0.55, 0.045]], [0.045, 0.078, 0.062, 0.03, 0.026], c, { seg: 13, smooth: 12 });
    s.ball(0, 0.59, 0.052, [0.042, 0.048, 0.044], c, { seg: 11 });
    s.at(0, 0.6, 0.098, () => s.cyl(0, 0, 0, 0.022, 0.003, 0.055, C.orange, { seg: 8 }), { rx: Math.PI / 2 });
    if (s.mid) { for (let i = 0; i < 3; i++) s.ball(0, 0.622 + (i === 1 ? 0.018 : 0.006), 0.03 + i * 0.022, [0.01, 0.022, 0.016], r, { seg: 7 }); s.ball(0, 0.562, 0.1, [0.01, 0.024, 0.012], r, { seg: 7 }); s.both(() => { s.ball(0.034, 0.603, 0.07, [0.014, 0.017, 0.015], C.white, { seg: 8 }); s.ball(0.045, 0.603, 0.075, [0.006, 0.009, 0.008], C.ink, { seg: 6 }); s.at(0.068, 0.27, 0.01, () => s.ball(0, 0, 0, [0.018, 0.07, 0.04], darker(c, 0.1), { seg: 9 }), { rz: 0.35 }); }); }
  }),
  'golden-rod': (s) => inFist(s, () => rod(s, C.gold, 0x7a2f3a, metal(C.red, 0.5), metal(C.gold, 0.85))),
  'war-hammer': (s) => inHand(s, () => {
    s.tube([[0, -0.3, 0], [0, 0.6, 0]], [0.021, 0.02], C.woodDark, { seg: 9 });
    const steel = metal(0x98a4b3, 0.8);
    s.at(0, 0.62, 0, () => {
      s.box(0, 0, 0, 0.13, 0.135, 0.2, steel, { centre: true, bevel: 0.026 });
      for (const z of [-0.125, 0.125]) s.box(0, 0, z, 0.155, 0.16, 0.07, metal(0x7b8798, 0.8), { centre: true, bevel: 0.022 });
      if (s.mid) { s.box(0, 0, 0, 0.138, 0.145, 0.03, metal(C.gold), { centre: true, bevel: 0.006 }); s.cyl(0, 0.065, 0, 0.026, 0.004, 0.06, metal(C.gold), { seg: 8 }); }
    });
    if (s.mid) for (const y of [-0.28, 0.5]) s.cyl(0, y, 0, 0.028, 0.028, 0.035, metal(C.gold), { seg: 10, bevel: 0.006 });
  }),
  'battle-axe': (s) => inHand(s, () => {
    s.tube([[0, -0.32, 0], [0, 0.68, 0]], [0.021, 0.018], 0x5a3b2a, { seg: 9 });
    const head: V2[] = [[0.018, 0.045], [0.085, 0.065], [0.17, 0.16], [0.215, 0.04], [0.215, -0.04], [0.17, -0.16], [0.085, -0.065], [0.018, -0.045]];
    for (const k of [1, -1]) blade(s, 0.5, head.map(([x, y]) => [x * k, y]), 0.034, metal(C.steel, 0.8), 0.014);
    s.cyl(0, 0.43, 0, 0.036, 0.036, 0.14, metal(C.steelDark, 0.7), { seg: 10, bevel: 0.01 });
    s.cyl(0, 0.68, 0, 0.022, 0.002, 0.09, metal(C.steel, 0.8), { seg: 8 });
    if (s.mid) for (const y of [-0.12, -0.02, 0.08]) s.cyl(0, y, 0, 0.0245, 0.0245, 0.05, 0x8e2f3a, { seg: 9, bevel: 0.006 });
  }),
  katana: (s) => inHand(s, () => {
    grip(s, -0.17, 0.08, 0.0165, 0x2b2d38);
    if (s.fine) for (let i = 0; i < 6; i++) s.box(0, -0.15 + i * 0.038, 0, 0.018, 0.018, 0.038, 0xd8d2c0, { bevel: 0.004 });
    s.cyl(0, 0.08, 0, 0.05, 0.05, 0.014, metal(C.gold), { seg: 14, bevel: 0.004 });
    const n = s.fine ? 9 : 4, edge: V2[] = [], spine: V2[] = [];
    for (let i = 0; i <= n; i++) { const t = i / n, bend = 0.075 * t * t; edge.push([-0.02 + bend, t * 0.72]); spine.push([0.02 + bend, t * 0.72 + (i === n ? 0.045 : 0)]); }
    blade(s, 0.093, [...edge, ...spine.reverse()], 0.014, metal(0xdde5ee, 0.95), 0.005);
  }),
  'wizard-staff': (s) => asStaff(s, () => {
    s.tube([[0.008, -0.52, 0], [-0.01, 0, 0.004], [0.008, 0.5, 0], [0, 0.88, 0]], [0.017, 0.019, 0.02, 0.026], C.woodDark, { seg: 9, smooth: 12 });
    // Roots that hold the orb.
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; s.tube([[0, 0.84, 0], [Math.sin(a) * 0.082, 0.95, Math.cos(a) * 0.082], [Math.sin(a + 0.4) * 0.092, 1.05, Math.cos(a + 0.4) * 0.092], [Math.sin(a + 0.9) * 0.045, 1.13, Math.cos(a + 0.9) * 0.045]], [0.02, 0.016, 0.012, 0.004], C.woodDark, { seg: 7, smooth: 10 }); }
    s.ball(0, 1.0, 0, 0.066, pulse(0xa87bff), { seg: 16 });
    if (s.mid) { s.tube([[0.02, 0.3, 0.0], [-0.018, 0.42, 0.018], [0.02, 0.54, 0.012], [-0.015, 0.66, 0.02]], 0.007, C.leaf, { seg: 5, smooth: 14 }); for (const [x, y] of [[0.03, 0.4], [-0.03, 0.52], [0.028, 0.63]]) s.ball(x, y, 0.018, [0.02, 0.012, 0.01], C.leafLight, { seg: 6 }); }
  }),
  trident: (s) => asStaff(s, () => {
    const gold = metal(C.gold, 0.85), tip = pulse(0x6fe6ff);
    shaft(s, 0.98, 0.018, gold);
    s.tube([[-0.13, 1.17, 0], [-0.125, 1.03, 0], [0, 0.97, 0], [0.125, 1.03, 0], [0.13, 1.17, 0]], 0.0175, gold, { seg: 8, smooth: 14, flat: 0.8 });
    s.tube([[0, 0.95, 0], [0, 1.24, 0]], [0.021, 0.0165], gold, { seg: 8 });
    for (const [x, y] of [[-0.13, 1.16], [0, 1.23], [0.13, 1.16]]) s.slab(x, y, 0, [[-0.013, 0], [-0.042, 0.03], [0, 0.135], [0.042, 0.03], [0.013, 0]], 0.022, tip, { bevel: 0.009 });
    if (s.mid) { gem(s, 0, 0.99, 0.026, 0.026, tip); for (const y of [0.13, 0.86]) s.cyl(0, y, 0, 0.026, 0.026, 0.026, 0x2f8f93, { seg: 10, bevel: 0.006 }); s.ball(0, -0.5, 0, 0.026, gold, { seg: 8 }); }
  }),
  swordfish: (s) => inHand(s, () => {
    const c = metal(0x4a78a8, 0.4), belly = 0xe4edf2;
    // Held by the tail. The bill does the work.
    s.tube([[0, -0.04, 0], [0, 0.08, 0], [0, 0.26, 0], [0, 0.42, 0], [0, 0.52, 0]], [0.021, 0.034, 0.088, 0.078, 0.036], c, { seg: 13, smooth: 14, flat: 1.3 });
    s.tube([[0, 0.12, 0.028], [0, 0.27, 0.05], [0, 0.44, 0.036]], [0.02, 0.066, 0.034], belly, { seg: 11, smooth: 9 });
    s.tube([[0, 0.5, 0.0], [0, 0.98, -0.012]], [0.024, 0.003], metal(0xc7d6e4, 0.8), { seg: 8, flat: 0.6 });
    blade(s, -0.08, [[0.0, 0.05], [0.1, -0.05], [0.12, -0.02], [0.03, 0.08], [-0.03, 0.08], [-0.12, -0.02], [-0.1, -0.05]], 0.018, darker(0x4a78a8, 0.25), 0.005);
    blade(s, 0.28, [[0.09, 0.12], [0.215, 0.02], [0.12, 0.0], [0.09, -0.06]], 0.016, darker(0x4a78a8, 0.25), 0.005);
    s.both(() => { s.ball(0.052, 0.455, -0.012, [0.016, 0.022, 0.022], C.white, { seg: 9 }); s.ball(0.065, 0.457, -0.012, [0.007, 0.012, 0.012], C.ink, { seg: 7 }); if (s.mid) s.at(0.08, 0.3, 0.045, () => s.ball(0, -0.03, 0, [0.01, 0.055, 0.026], darker(0x4a78a8, 0.25), { seg: 8 }), { rz: 0.6 }); });
    if (s.fine) for (let i = 0; i < 4; i++) star(s, 0.0, 0.2 + i * 0.07, -0.14 - (i % 2) * 0.02, 0.012, pulse(0xbfeaff), 0.006);
  }),
  'tide-hook': (s) => inHand(s, () => {
    const iron = metal(0x2f4a5c, 0.7), sea = pulse(0x4fe8dc);
    s.tube([[0, -0.34, 0], [0, 0.72, 0]], [0.024, 0.026], iron, { seg: 9 });
    s.tube([[0, -0.34, 0.0], [0, -0.41, 0.04], [0, -0.46, 0], [0, -0.41, -0.04], [0, -0.34, 0]], 0.013, iron, { seg: 7, smooth: 12 });
    // An anchor with a wave breaking off it.
    s.tube([[0, 0.5, 0.31], [0, 0.66, 0.24], [0, 0.755, 0.1], [0, 0.78, 0], [0, 0.755, -0.1], [0, 0.66, -0.24], [0, 0.5, -0.31]], [0.006, 0.034, 0.044, 0.048, 0.044, 0.034, 0.006], iron, { seg: 10, smooth: 18 });
    for (const k of [-1, 1]) {
      blade(s, 0.51, [[k * -0.31, -0.07], [k * -0.36, 0.09], [k * -0.24, 0.05]], 0.034, iron, 0.012);
      s.tube([[0.0, 0.56, k * 0.3], [0, 0.72, k * 0.255], [0, 0.82, k * 0.11], [0, 0.835, 0]], [0.004, 0.016, 0.02, 0.022], sea, { seg: 8, smooth: 12 });
    }
    s.ball(0, 0.77, 0, [0.062, 0.062, 0.062], sea, { seg: 13 });
    if (s.mid) for (let i = 0; i < 7; i++) { const a = -1.3 + i * 0.43; s.ball(0.0, 0.83 + Math.cos(a) * 0.075, Math.sin(a) * 0.26, 0.014 + (i % 3) * 0.007, sea, { seg: 8 }); }
    s.tube(Array.from({ length: 13 }, (_, i): V3 => [Math.sin(i * 1.2) * 0.028, -0.24 + i * 0.075, Math.cos(i * 1.2) * 0.028]), 0.008, sea, { seg: 5, smooth: s.fine ? 40 : 16 });
  }),
  'sun-blade': (s) => inHand(s, () => {
    const gold = metal(C.gold, 0.9), sun = pulse(0xffc94a), hot = pulse(0xfff3c4);
    grip(s, -0.16, 0.09, 0.019, 0x8e2f3a);
    s.ball(0, -0.18, 0, 0.032, gold, { seg: 10 });
    // A sun for a guard.
    s.at(0, 0.13, 0, () => {
      s.at(0, 0, 0, () => s.cyl(0, -0.024, 0, 0.068, 0.068, 0.048, gold, { seg: 18, bevel: 0.01 }), { rz: Math.PI / 2 });
      s.at(0, 0, 0, () => s.cyl(0, -0.03, 0, 0.042, 0.042, 0.06, hot, { seg: 14, bevel: 0.008 }), { rz: Math.PI / 2 });
      const n = 8; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; if (i === 0) continue; s.at(0, 0, 0, () => s.at(0, 0.06, 0, () => s.cyl(0, 0, 0, 0.018, 0.001, i % 2 ? 0.055 : 0.085, gold, { seg: 6 })), { rx: a }); }
    });
    // Blade with a flickering edge.
    const pts: V2[] = [], n = s.fine ? 14 : 6;
    for (let i = 0; i <= n; i++) { const t = i / n; pts.push([-(0.05 * (1 - t ** 3) + (i % 2 ? 0.012 : 0)), t * 0.76]); }
    for (let i = n - 1; i >= 0; i--) { const t = i / n; pts.push([0.05 * (1 - t ** 3) + (i % 2 ? 0 : 0.012), t * 0.76]); }
    blade(s, 0.17, pts, 0.026, sun, 0.01);
    blade(s, 0.17, [[-0.02, 0], [0.02, 0], [0.012, 0.5], [0, 0.64], [-0.012, 0.5]], 0.032, hot, 0.008);
  }),
} satisfies Record<string, (s: Sculpt) => void>;

