import { C, darker, lighter, metal, pulse, secondary, type Paint } from '../kit/paint';
import type { Sculpt } from '../kit/sculpt';
import { legs, legSkin, skirtSkin } from './cloth';
import { star } from './hatKit';
import { B } from './rig';

/** Runs `fn` for each leg with the x of its middle and the side it is on. */
const each = (s: Sculpt, fn: (x: number, side: 1 | -1) => void) => {
  for (const side of [1, -1] as const) s.bone(legSkin(side > 0), () => fn(side * 0.103, side));
};
/** How thick trousers of size r are at height y. Matches `legs`. */
const girth = (y: number, r = 0.084) => r - (0.57 - y) * 0.035;
const ring = (s: Sculpt, y: number, h: number, paint: Paint, r = 0.084, out = 0.004) => each(s, (x) => { const w = girth(y, r) + out; s.lathe(x, y, 0, [[w - 0.012, 0], [w, 0.002], [w, h - 0.002], [w - 0.012, h]], paint, { seg: 13 }); });
/** A patch sewn on the front of a leg. */
const sewn = (s: Sculpt, side: 1 | -1, y: number, w: number, h: number, paint: Paint, r = 0.084) => s.bone(legSkin(side > 0), () => s.cloth(4, 2, (u, v) => { const a = (u - 0.5) * (w / 0.08), g = girth(y, r) + 0.005; return [side * 0.102 + Math.sin(a) * g, y + (0.5 - v) * h, Math.cos(a) * g]; }, paint, { centre: [side * 0.102, y, 0] }));

export const LEGS = {
  shorts: (s) => legs(s, 0xc9a56b, { r: 0.092, to: 0.33, cuff: darker(0xc9a56b, 0.15) }),
  'swim-trunks': (s) => {
    const c = 0xff7a59;
    legs(s, c, { r: 0.093, to: 0.36 });
    if (s.mid) each(s, (x) => { for (let i = 0; i < 5; i++) { const a = i * 1.35 + (x > 0 ? 0 : 0.6), y = 0.4 + (i % 3) * 0.05, g = girth(y, 0.093) + 0.002; s.at(x + Math.sin(a) * g, y, Math.cos(a) * g, () => s.ball(0, 0, 0, [0.018, 0.018, 0.005], C.yellow, { seg: 8 }), { ry: a }); } });
  },
  'patched-trousers': (s) => {
    const c = 0x6d7f94;
    legs(s, c, { cuff: lighter(c, 0.2) });
    if (!s.mid) return;
    sewn(s, 1, 0.33, 0.075, 0.09, 0xc7503f);
    sewn(s, -1, 0.44, 0.07, 0.075, 0xe3b04b);
    sewn(s, -1, 0.2, 0.055, 0.06, 0x5ba04f);
    if (s.fine) for (const [k, y, h] of [[1, 0.33, 0.09], [-1, 0.44, 0.075]] as const) s.bone(legSkin(k > 0), () => { for (const e of [-1, 1]) for (let i = -1; i <= 1; i++) { const g = girth(y) + 0.007; s.box(k * 0.102 + Math.sin(i * 0.33) * g, y + e * h * 0.5 - 0.009, Math.cos(i * 0.33) * g, 0.005, 0.018, 0.005, C.cream, { bevel: 0.001 }); } });
  },
  'striped-trousers': (s) => {
    const c = 0xf0e6d0, d = 0x7d55b8;
    legs(s, c, { r: 0.088, flare: 0.016 });
    if (s.mid) each(s, (x) => { const n = s.fine ? 7 : 5; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; s.cloth(1, 8, (u, v) => { const y = 0.085 + v * 0.47, g = girth(y, 0.088) + 0.016 * Math.max(0, 1 - (y - 0.09) / 0.25) + 0.003, b = a + (u - 0.5) * 0.42; return [x + Math.sin(b) * g - Math.sign(x) * 0.005 * v, y, Math.cos(b) * g]; }, d, { centre: [x, 0.3, 0] }); } });
  },
  kilt: (s) => {
    const c = 0x2f6e52, d = 0x1f3f4a, l = 0xd8493b;
    // Bare knees, thick socks.
    legs(s, c, { to: 0.45, r: 0.08 });
    each(s, (x) => { s.tube([[x, 0.24, 0], [x * 1.01, 0.09, 0]], [0.062, 0.055], C.cream, { seg: 11, caps: 'flat' }); s.lathe(x, 0.215, 0, [[0.055, 0], [0.069, 0.004], [0.069, 0.036], [0.055, 0.04]], 0xe6dcc0, { seg: 12 }); });
    const n = s.fine ? 60 : 24;
    s.bone(skirtSkin, () => {
      s.cloth(n, 3, (u, v) => { const a = u * Math.PI * 2, front = Math.max(0, Math.cos(a)) ** 6, r = 0.19 + v * 0.052 + (Math.round(u * n) % 3 === 0 ? 0.01 * v : 0) * (1 - front); return [Math.sin(a) * r, 0.65 - v * 0.29, Math.cos(a) * r * 0.8]; }, c, { closed: true, back: darker(c, 0.35) });
      if (s.mid) for (const [y, h, p] of [[0.4, 0.022, d], [0.48, 0.022, d], [0.56, 0.022, d], [0.445, 0.007, l], [0.525, 0.007, l]] as const) { const r = 0.19 + ((0.65 - y) / 0.29) * 0.052 + 0.008; s.lathe(0, y, 0, [[r - 0.006, 0], [r, 0.001], [r - 0.002, h - 0.001], [r - 0.008, h]], p, { seg: 26, flat: 0.8 }); }
    });
    s.bone(B.hips, () => { s.lathe(0, 0.615, 0, [[0.18, 0], [0.203, 0.003], [0.203, 0.036], [0.18, 0.04]], 0x3a2a24, { seg: 20, flat: 0.8 }); if (s.mid) { s.ball(0, 0.5, 0.183, [0.048, 0.056, 0.024], C.cream, { seg: 11 }); s.ball(0, 0.54, 0.188, [0.046, 0.02, 0.024], metal(C.gold), { seg: 10 }); } });
  },
  'fishing-waders': (s) => {
    const c = { c: 0x6b7a4a, shine: 0.18 };
    legs(s, c, { r: 0.099 });
    each(s, (x) => { s.lathe(x, 0.05, 0, [[0.07, 0], [0.083, 0.01], [0.089, 0.16], [0.094, 0.165], [0.094, 0.185], [0.08, 0.19]], { c: 0x4b5638, shine: 0.25 }, { seg: 13 }); });
    if (s.mid) sewn(s, 1, 0.4, 0.09, 0.09, { c: 0x5a683e, shine: 0.1 }, 0.099);
  },
  'dojo-trousers': (s) => {
    const c = 0xf4f0e4;
    legs(s, c, { r: 0.1, to: 0.15, flare: 0.026 });
    ring(s, 0.152, 0.018, 0xd9d2c0, 0.126, 0.003);
  },
  'pirate-breeches': (s) => {
    const c = 0xe9dfc8;
    legs(s, c, { r: 0.1, to: 0.27 });
    ring(s, 0.262, 0.03, 0x8e2f3a, 0.1, 0.0);
    each(s, (x) => { s.tube([[x, 0.28, 0], [x * 1.01, 0.09, 0]], [0.062, 0.053], C.white, { seg: 11, caps: 'none' }); if (s.mid) for (const y of [0.11, 0.155, 0.2, 0.245]) s.lathe(x, y, 0, [[0.05, 0], [0.0615 - (0.25 - y) * 0.03, 0.002], [0.0625 - (0.25 - y) * 0.03, 0.02], [0.05, 0.022]], 0xc7503f, { seg: 11 }); });
    // Sash tied at the side.
    s.bone(B.hips, () => { s.lathe(0, 0.6, 0, [[0.176, 0], [0.192, 0.008], [0.19, 0.05], [0.176, 0.058]], 0xc7503f, { seg: 20, flat: 0.78 }); if (s.mid) s.cloth(3, 5, (u, v) => [0.15 + (u - 0.5) * 0.05 * (0.6 + v) + v * 0.035, 0.625 - v * 0.24, 0.1 + v * 0.028], 0xc7503f); });
  },
  tutu: (s) => {
    const c = 0xf4a6c4;
    legs(s, 0xf7e8ee, { r: 0.074 });
    for (let j = 0; j < (s.mid ? 3 : 1); j++) {
      const n = s.fine ? 48 : 20;
      s.bone(B.hips, () => s.cloth(n, 2, (u, v) => { const a = u * Math.PI * 2, r = 0.17 + v * (0.21 - j * 0.03); return [Math.sin(a) * r, 0.605 - j * 0.028 - v * (0.03 + j * 0.045) + (Math.round(u * n) % 2) * 0.026 * v, Math.cos(a) * r * 0.9]; }, [c, lighter(c, 0.35), c][j], { closed: true, back: lighter(c, 0.25) }));
    }
    s.bone(B.hips, () => s.lathe(0, 0.59, 0, [[0.17, 0], [0.19, 0.004], [0.188, 0.036], [0.17, 0.04]], 0xd86f9c, { seg: 20, flat: 0.8 }));
  },
  'leather-chaps': (s) => {
    const c = 0x8a5a35;
    legs(s, secondary(0.9), { r: 0.08 });
    each(s, (x, side) => {
      s.lathe(x, 0, 0, [[0.082, 0.08], [0.088, 0.085], [0.086, 0.3], [0.096, 0.5], [0.09, 0.52]], c, { seg: 14, from: side > 0 ? -0.5 : -2.65, arc: 3.15 });
      if (s.mid) { const n = s.fine ? 9 : 5; for (let i = 0; i < n; i++) s.at(x + side * 0.088, 0.13 + (i / n) * 0.38, -0.01, () => s.cloth(1, 1, (u, v) => [side * v * 0.055, (u - 0.5) * 0.026 - v * 0.018, 0], lighter(c, 0.18), {})); }
    });
    s.bone(B.hips, () => { s.lathe(0, 0.6, 0, [[0.176, 0], [0.19, 0.004], [0.19, 0.036], [0.176, 0.04]], darker(c, 0.35), { seg: 20, flat: 0.78 }); if (s.mid) s.ball(0, 0.62, 0.152, [0.034, 0.026, 0.01], metal(C.gold), { seg: 12 }); });
  },
  'plate-greaves': (s) => {
    const steel = metal(0xa9b4c2, 0.85), gold = metal(C.gold, 0.7);
    legs(s, metal(0x5c6878, 0.5), { r: 0.078 });
    each(s, (x) => {
      s.lathe(x, 0, 0, [[0.07, 0.39], [0.092, 0.395], [0.1, 0.5], [0.09, 0.545], [0.07, 0.55]], steel, { seg: 14, smooth: true });
      s.lathe(x, 0, 0, [[0.06, 0.085], [0.074, 0.09], [0.086, 0.2], [0.083, 0.27], [0.065, 0.275]], steel, { seg: 14, smooth: true });
    });
    for (const [b, x] of [[B.shinL, 0.104], [B.shinR, -0.104]] as const) s.bone(b, () => { s.ball(x, 0.335, 0.03, [0.077, 0.068, 0.074], steel, { seg: 12 }); if (s.mid) s.ball(x, 0.335, 0.096, [0.026, 0.03, 0.02], gold, { seg: 9 }); });
    if (s.mid) { ring(s, 0.392, 0.014, gold, 0.084, 0.017); each(s, (x) => s.lathe(x, 0.262, 0, [[0.07, 0], [0.088, 0.002], [0.088, 0.013], [0.07, 0.015]], gold, { seg: 13 })); }
  },
  'gilded-trousers': (s) => {
    const c = 0x3a2350, gold = metal(C.gold, 0.8);
    legs(s, { c, shine: 0.2 }, { r: 0.09, cuff: gold });
    // Vines of gold thread up the outside of each leg.
    each(s, (x, side) => {
      const at = (y: number, a: number, out = 0.003) => [x + side * Math.cos(a) * (girth(y, 0.09) + out), y, Math.sin(a) * (girth(y, 0.09) + out)] as const;
      s.tube(Array.from({ length: 12 }, (_, i) => at(0.13 + i * 0.037, 0.95 + Math.sin(i * 1.15) * 0.4)), 0.0065, gold, { seg: 5, smooth: s.fine ? 26 : 12 });
      if (s.mid) for (let i = 1; i < 11; i++) { const p = at(0.13 + i * 0.037, 0.95 + Math.sin(i * 1.15) * 0.4 + (i % 2 ? 0.28 : -0.28)); s.ball(p[0], p[1], p[2], [0.012, 0.017, 0.012], i % 3 ? gold : pulse(0xffd873), { seg: 7 }); }
    });
  },
  'comet-leggings': (s) => {
    const c = 0x1d1f4e, trail = pulse(0x8ab6ff);
    legs(s, { c, shine: 0.35 }, { r: 0.08 });
    each(s, (x, side) => {
      for (const [turn, y0] of [[0, 0.5], [2.4, 0.42]] as const) {
        const at = (t: number, out: number) => { const y = y0 - t * 0.32, a = turn + side * t * 3.6, g = girth(y, 0.08) + out; return [x + Math.sin(a) * g, y, Math.cos(a) * g] as const; };
        s.tube([0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => at(t, 0.002)), [0.013, 0.011, 0.009, 0.006, 0.004, 0.001], trail, { seg: 6, smooth: s.fine ? 16 : 8 });
        const p = at(0, 0.004); s.ball(p[0], p[1], p[2], 0.021, pulse(0xfff0b8), { seg: 8 });
      }
      if (s.fine) for (let i = 0; i < 12; i++) { const y = 0.12 + ((i * 0.618) % 1) * 0.42, a = i * 2.1, g = girth(y, 0.08) + 0.001; s.at(x + Math.sin(a) * g, y, Math.cos(a) * g, () => star(s, 0, 0, 0, 0.011, pulse(C.white), 0.006), { ry: a }); }
    });
  },
} satisfies Record<string, (s: Sculpt) => void>;
