import { C, darker, metal, primary, type Paint } from '../kit/paint';
import type { Sculpt, V3 } from '../kit/sculpt';
import { legs, plainShirt, skirtSkin, sleeves, torso, trunk } from './cloth';
import { B } from './rig';

/** z of the front of a shirt at height y, so buttons and badges sit on the cloth. */
export const frontZ = (y: number, puff = 0) => {
  const pts = [[0.55, 0.19], [0.62, 0.176], [0.72, 0.167], [0.84, 0.175], [0.94, 0.188], [1.01, 0.17], [1.06, 0.088]];
  let i = 0;
  while (i < pts.length - 2 && pts[i + 1][0] < y) i++;
  const t = Math.min(1, Math.max(0, (y - pts[i][0]) / (pts[i + 1][0] - pts[i][0])));
  return (pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t + puff) * 0.74;
};

export function collar(s: Sculpt, paint: Paint, r = 0.1, h = 0.045) {
  s.bone(B.chest, () => s.lathe(0, 0, 0, [[r + 0.012, 1.035], [r, 1.035 + h], [r - 0.018, 1.035 + h], [r - 0.012, 1.03]], paint, { seg: 16, flat: 0.88 }));
}
export function buttons(s: Sculpt, ys: number[], paint: Paint, x = 0, puff = 0, r = 0.013) {
  if (!s.fine) return;
  s.bone(trunk, () => { for (const y of ys) s.ball(x, y, frontZ(y, puff) + 0.004, [r, r, 0.007], paint, { seg: 8 }); });
}
/** A strip of cloth down the front. */
export function placket(s: Sculpt, y0: number, y1: number, w: number, paint: Paint, puff = 0) {
  if (!s.mid) return;
  s.bone(trunk, () => s.cloth(2, 6, (u, v) => { const y = y1 + (y0 - y1) * v, x = (u - 0.5) * w; return [x, y, frontZ(y, puff) * Math.sqrt(Math.max(0, 1 - (x / (0.17 + puff)) ** 2)) + 0.004]; }, paint, { centre: [0, 0.8, -0.1] }));
}

export const TOPS = {
  'sailor-shirt': (s) => {
    const white = 0xf6f2e6, blue = 0x35619a;
    torso(s, white);
    if (s.mid) s.bone(trunk, () => { for (let i = 0; i < 5; i++) { const y = 0.6 + i * 0.075; const r = frontZ(y + 0.015) / 0.74 + 0.003; s.lathe(0, 0, 0, [[r - 0.01, y], [r, y + 0.003], [r, y + 0.03], [r - 0.01, y + 0.033]], blue, { seg: 18, flat: 0.74, smooth: true }); } });
    sleeves(s, white, { cuff: blue });
    // Square collar and a neckerchief.
    if (s.mid) s.bone(B.chest, () => {
      s.box(0, 0.9, -0.137, 0.27, 0.15, 0.02, blue, { bevel: 0.01, taper: [0.75, 1], lean: [0, 0.03] });
      s.both(() => s.tube([[0.105, 1.045, -0.05], [0.115, 1.03, 0.05], [0.055, 0.965, 0.128], [0.0, 0.91, 0.138]], [0.028, 0.03, 0.026, 0.012], blue, { seg: 7, smooth: 7, flat: 0.55 }));
      s.ball(0, 0.905, 0.145, [0.024, 0.02, 0.016], C.red, { seg: 8 });
      for (const k of [-1, 1]) s.at(k * 0.014, 0.9, 0.142, () => s.box(0, -0.075, 0, 0.034, 0.075, 0.01, C.red, { bevel: 0.004, taper: [0.5, 1] }), { rz: k * 0.25 });
    });
  },
  'puffy-vest': (s) => {
    const c = 0xe0523c;
    torso(s, 0xefe1c2);
    torso(s, darker(c, 0.25), { puff: 0.014, hem: 0.59 });
    sleeves(s, 0xefe1c2);
    s.bone(trunk, () => {
      const rows = s.mid ? 5 : 2;
      for (let i = 0; i < rows; i++) {
        const y = 0.6 + (i + 0.5) * (0.42 / rows), r = frontZ(y) / 0.74;
        s.lathe(0, y, 0, [[r, -0.21 / rows], [r + 0.036, -0.15 / rows], [r + 0.05, 0], [r + 0.036, 0.15 / rows], [r, 0.21 / rows]], c, { seg: 20, flat: 0.8, smooth: true, shade: [0.85, 1.05] });
      }
    });
    s.bone(B.chest, () => s.lathe(0, 0, 0, [[0.115, 1.02], [0.128, 1.05], [0.122, 1.095], [0.1, 1.1], [0.092, 1.04]], c, { seg: 16, flat: 0.92, smooth: true }));
    if (s.fine) s.bone(trunk, () => s.tube([0.6, 0.72, 0.86, 0.96, 1.03].map((y): V3 => [0, y, (frontZ(y) / 0.74 + 0.05) * 0.8]), 0.009, metal(C.steel), { seg: 5 }));
  },
  'long-coat': (s) => {
    const c = 0x2f3d66, brass = metal(C.gold);
    torso(s, c, { puff: 0.014 });
    s.bone(skirtSkin, () => s.lathe(0, 0, 0, [[0.19, 0.5], [0.24, 0.262], [0.252, 0.27], [0.228, 0.42], [0.206, 0.56], [0.19, 0.67]], c, { seg: 22, flat: 0.8, shade: [0.8, 1] }));
    sleeves(s, c, { r: 0.069, cuff: metal(C.gold, 0.4) });
    placket(s, 0.6, 1.02, 0.02, darker(c, 0.35), 0.016);
    collar(s, brass, 0.108, 0.055);
    for (const x of [-0.055, 0.055]) buttons(s, [0.68, 0.77, 0.86, 0.95], brass, x, 0.012, 0.015);
    if (s.mid) {
      s.bone(trunk, () => s.lathe(0, 0.655, 0, [[0.176, 0], [0.19, 0.004], [0.19, 0.036], [0.176, 0.04]], 0x5a3b2a, { seg: 20, flat: 0.76 }));
      for (const [b, x] of [[B.armL, 1], [B.armR, -1]] as const) s.bone(b, () => { s.ball(x * 0.215, 1.035, 0, [0.075, 0.022, 0.066], brass, { seg: 12 }); if (s.fine) for (let i = 0; i < 6; i++) s.box(x * (0.245 + 0.014 * Math.sin(i)), 0.985, -0.05 + i * 0.02, 0.013, 0.045, 0.013, brass, { bevel: 0.004 }); });
    }
  },
} satisfies Record<string, (s: Sculpt) => void>;

export { legs, plainShirt, primary };
