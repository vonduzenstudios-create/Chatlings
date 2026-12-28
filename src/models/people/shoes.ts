import { C, darker, lighter, metal, pulse, skin, type Paint } from '../kit/paint';
import { Motion, type Sculpt, type V3 } from '../kit/sculpt';
import { feet, shins, shoes } from './cloth';
import { gem, star } from './hatKit';

/** The leg of a boot, from the ankle up to `top`. Wide enough to take a trouser leg. */
function shaft(s: Sculpt, top: number, paint: Paint, wide = 0.088, trim?: Paint) {
  shins(s, (x) => {
    s.lathe(x, 0, 0, [[0.06, 0.055], [0.076, 0.065], [0.079, 0.12], [wide, top - 0.006], [wide - 0.004, top], [wide - 0.02, top]], paint, { seg: 14 });
    if (trim) s.lathe(x, top - 0.03, 0, [[wide - 0.012, 0], [wide + 0.005, 0.003], [wide + 0.007, 0.03], [wide - 0.014, 0.036]], trim, { seg: 14 });
  });
}
const laces = (s: Sculpt, paint: Paint, n = 3) => { if (s.fine) feet(s, (x) => { for (let i = 0; i < n; i++) s.at(x, 0.119 - i * 0.012, 0.052 + i * 0.027, () => s.box(0, 0, 0, 0.056 - i * 0.004, 0.011, 0.011, paint, { bevel: 0.004 }), { rx: 0.4 }); }); };

export const FEET = {
  sandals: (s) => {
    const c = 0x9a6a3e;
    feet(s, (x) => {
      s.ball(x, 0.052, 0.04, [0.058, 0.042, 0.108], skin(0.97), { seg: 11, pow: 2.4 });
      s.cyl(x, 0.05, -0.008, 0.05, 0.05, 0.09, skin(0.97), { seg: 10 });
      if (s.fine) for (let i = -2; i <= 2; i++) s.ball(x + i * 0.021, 0.04, 0.142 - Math.abs(i) * 0.008, [0.0125, 0.013, 0.017], skin(), { seg: 6 });
      s.ball(x, 0.014, 0.045, [0.072, 0.016, 0.132], c, { seg: 12, pow: 3 });
      s.tube([[x - 0.064, 0.02, 0.07], [x - 0.04, 0.083, 0.07], [x, 0.099, 0.066], [x + 0.04, 0.083, 0.07], [x + 0.064, 0.02, 0.07]], 0.013, c, { seg: 6, smooth: 9 });
      s.lathe(x, 0.085, -0.008, [[0.045, 0], [0.056, 0.003], [0.056, 0.024], [0.045, 0.027]], c, { seg: 11 });
    });
  },
  'rubber-boots': (s) => {
    const c = { c: 0x4a8f5c, shine: 0.3 };
    shoes(s, c, 0xe6dfc8);
    shaft(s, 0.245, c, 0.09, { c: lighter(0x4a8f5c, 0.35), shine: 0.3 });
  },
  'canvas-sneakers': (s) => {
    shoes(s, 0xd9483b, C.white, { top: 0.07, r: 0.072, toe: C.white });
    laces(s, C.white);
    if (s.fine) feet(s, (x) => { const k = Math.sign(x); s.at(x + k * 0.067, 0.1, -0.008, () => star(s, 0, 0, 0, 0.02, C.white, 0.008), { ry: (k * Math.PI) / 2 }); });
  },
  'work-boots': (s) => {
    const c = 0xb98144;
    shoes(s, c, 0x3a2f2a);
    shaft(s, 0.185, c, 0.083, darker(c, 0.3));
    laces(s, 0x4c3527, 3);
    if (s.fine) feet(s, (x) => { for (let i = 0; i < 2; i++) s.box(x, 0.128 + i * 0.024, 0.062, 0.05, 0.01, 0.012, 0x4c3527, { bevel: 0.004 }); });
  },
  'wooden-clogs': (s) => {
    const c = 0xe3b766;
    feet(s, (x) => {
      s.ball(x, 0.052, 0.045, [0.074, 0.054, 0.135], c, { seg: 14, pow: 2.5, shade: [0.8, 1.05] });
      s.tube([[x, 0.055, 0.13], [x, 0.075, 0.178], [x, 0.108, 0.196]], [0.05, 0.03, 0.009], c, { seg: 9, smooth: 6 });
      s.lathe(x, 0.07, -0.01, [[0.05, 0], [0.068, 0.004], [0.066, 0.028], [0.052, 0.032]], darker(c, 0.15), { seg: 12, flat: 1.1 });
      if (s.fine) { s.ball(x, 0.098, 0.1, [0.018, 0.012, 0.018], C.red, { seg: 8 }); for (const k of [-1, 1]) s.ball(x + k * 0.024, 0.094, 0.1, [0.013, 0.008, 0.009], C.leaf, { seg: 6 }); }
    });
  },
  'swim-fins': (s) => {
    const c = { c: 0x2f8f93, shine: 0.25 };
    feet(s, (x) => {
      s.ball(x, 0.05, 0.03, [0.066, 0.046, 0.1], c, { seg: 12, pow: 2.5 });
      s.cyl(x, 0.05, -0.008, 0.052, 0.05, 0.08, skin(0.97), { seg: 10 });
      s.at(x, 0.022, 0.08, () => s.slab(0, 0, 0, [[-0.05, 0], [-0.098, 0.2], [-0.05, 0.215], [0, 0.2], [0.05, 0.215], [0.098, 0.2], [0.05, 0]], 0.022, c, { bevel: 0.006 }), { rx: Math.PI / 2 });
      if (s.mid) for (const k of [-1, 0, 1]) s.tube([[x + k * 0.026, 0.04, 0.1], [x + k * 0.052, 0.037, 0.27]], [0.011, 0.007], C.yellow, { seg: 6 });
    });
  },
  'roller-skates': (s) => {
    const c = 0xf6f2e8;
    feet(s, (x) => {
      s.ball(x, 0.1, 0.045, [0.064, 0.05, 0.115], c, { seg: 12, pow: 2.5 });
      s.box(x, 0.052, 0.04, 0.09, 0.016, 0.21, metal(C.steelDark), { bevel: 0.005 });
      for (const z of [-0.03, 0.11]) for (const k of [-1, 1]) s.at(x + k * 0.05, 0.031, z, () => s.cyl(0, -0.016, 0, 0.031, 0.031, 0.032, C.coral, { seg: 12, bevel: 0.007 }), { rz: Math.PI / 2 });
      s.ball(x, 0.052, 0.168, [0.024, 0.024, 0.022], C.yellow, { seg: 8 });
    });
    shins(s, (x) => {
      s.lathe(x, 0, 0, [[0.06, 0.09], [0.079, 0.1], [0.084, 0.205], [0.068, 0.211]], c, { seg: 13 });
      if (s.mid) s.lathe(x, 0.184, 0, [[0.07, 0], [0.088, 0.002], [0.088, 0.014], [0.07, 0.016]], C.coral, { seg: 13 });
      if (s.fine) for (let i = 0; i < 3; i++) s.box(x, 0.12 + i * 0.022, 0.08, 0.05, 0.01, 0.012, C.coral, { bevel: 0.004 });
    });
  },
  'pirate-boots': (s) => {
    const c = { c: 0x3d2c27, shine: 0.2 };
    shoes(s, c, 0x1f1917);
    shaft(s, 0.27, c, 0.09);
    shins(s, (x) => {
      // Folded cuff and a big buckle.
      s.lathe(x, 0, 0, [[0.088, 0.205], [0.11, 0.2], [0.105, 0.28], [0.088, 0.285]], { c: 0x57402f, shine: 0.2 }, { seg: 14 });
      if (s.mid) { s.at(x, 0.108, 0.07, () => { s.box(0, 0, 0, 0.055, 0.045, 0.014, metal(C.gold), { bevel: 0.006 }); s.box(0, 0.012, 0.006, 0.03, 0.021, 0.012, c, { bevel: 0.003 }); }, { rx: -0.75 }); }
    });
  },
  'bunny-slippers': (s) => {
    const c = 0xf6c3d2;
    feet(s, (x) => {
      s.ball(x, 0.062, 0.05, [0.08, 0.064, 0.13], c, { seg: 14, pow: 2.2, shade: [0.86, 1.04] });
      s.lathe(x, 0.085, -0.02, [[0.05, 0], [0.07, 0.008], [0.068, 0.034], [0.052, 0.04]], C.white, { seg: 12, smooth: true });
      for (const k of [-1, 1]) {
        s.tube([[x + k * 0.028, 0.115, 0.07], [x + k * 0.046, 0.175, 0.045], [x + k * 0.062, 0.215, 0.0]], [0.018, 0.024, 0.01], c, { seg: 8, smooth: 6, flat: 0.55 });
        s.ball(x + k * 0.032, 0.088, 0.153, [0.01, 0.013, 0.008], C.ink, { seg: 7 });
        if (s.fine) s.ball(x + k * 0.05, 0.07, 0.15, [0.014, 0.009, 0.007], 0xee8fa9, { seg: 7 });
      }
      s.ball(x, 0.074, 0.18, [0.013, 0.01, 0.009], 0xd86f8c, { seg: 7 });
      s.ball(x, 0.066, -0.075, 0.03, C.white, { seg: 9 });
    });
  },
  'winged-boots': (s) => {
    const c = 0x8c5a2f, gold = metal(C.gold, 0.8);
    shoes(s, c, 0x4a2f1d, { toe: gold });
    shaft(s, 0.21, c, 0.085, gold);
    shins(s, (x) => {
      const k = Math.sign(x);
      s.moving(Motion.flap, [x + k * 0.082, 0.15, -0.01], () => { for (let i = 0; i < (s.mid ? 4 : 2); i++) s.at(x + k * 0.084, 0.15 + i * 0.012, -0.01, () => s.ball(0, 0.0, -0.062 + i * 0.008, [0.011, 0.02, 0.072 - i * 0.01], i % 2 ? pulse(0xe9f4ff) : C.white, { seg: 8 }), { ry: -k * 0.55, rx: 0.25 + i * 0.32 }); });
      if (s.mid) gem(s, x, 0.165, 0.086, 0.018, pulse(0x6fd0ff));
    });
  },
  sabatons: (s) => {
    const steel = metal(0xa9b4c2, 0.85), dark = metal(0x7d8a9b, 0.8), gold = metal(C.gold, 0.7);
    feet(s, (x) => {
      s.ball(x, 0.03, 0.04, [0.07, 0.03, 0.13], C.steelDark, { seg: 12, pow: 3 });
      for (let i = 0; i < 4; i++) s.ball(x, 0.05 - i * 0.004, 0.0 + i * 0.04, [0.074 - i * 0.006, 0.062 - i * 0.008, 0.064], i % 2 ? dark : steel, { seg: 12, pow: 2.4 });
      s.tube([[x, 0.036, 0.15], [x, 0.03, 0.215]], [0.034, 0.004], gold, { seg: 8 });
    });
    shins(s, (x) => {
      s.lathe(x, 0.07, 0, [[0.062, 0], [0.079, 0.006], [0.087, 0.09], [0.072, 0.096]], steel, { seg: 14 });
      s.lathe(x, 0.15, 0, [[0.07, 0], [0.091, 0.002], [0.091, 0.014], [0.07, 0.016]], gold, { seg: 14 });
      if (s.mid) s.ball(x + Math.sign(x) * 0.08, 0.11, 0, [0.014, 0.022, 0.022], gold, { seg: 9 });
    });
  },
  'moon-boots': (s) => {
    const c = 0xdfe4ee, glow = pulse(0x9fb8ff);
    feet(s, (x) => {
      s.ball(x, 0.068, 0.045, [0.086, 0.066, 0.138], c, { seg: 14, pow: 2.5 });
      s.ball(x, 0.022, 0.047, [0.092, 0.024, 0.146], glow, { seg: 14, pow: 3 });
    });
    shins(s, (x) => {
      const rows: V3[] = [[0.1, 0.09, 0.027], [0.15, 0.094, 0.027], [0.2, 0.096, 0.027], [0.245, 0.095, 0.022]];
      for (const [y, r, h] of rows) s.lathe(x, y, 0, [[r - 0.02, -h], [r - 0.002, -h * 0.7], [r + 0.006, 0], [r - 0.002, h * 0.7], [r - 0.02, h]], c, { seg: 14, smooth: true, shade: [0.84, 1.03] });
      if (s.mid) { s.at(x + Math.sign(x) * 0.1, 0.175, 0, () => { s.lathe(0, 0, 0, [[0, 0], [0.027, 0.004], [0, 0.012]], glow, { seg: 10 }); }, { rz: -Math.sign(x) * Math.PI / 2 }); star(s, x, 0.215, 0.102, 0.02, glow, 0.012); star(s, x, 0.16, 0.1, 0.013, glow, 0.012); }
    });
  },
} satisfies Record<string, (s: Sculpt) => void>;
