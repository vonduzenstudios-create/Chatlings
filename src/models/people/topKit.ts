import type { Paint } from '../kit/paint';
import type { Sculpt, V3 } from '../kit/sculpt';
import { skirtSkin, trunk } from './cloth';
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

/** A point on the front of a shirt, `out` above the cloth. */
export const onChest = (x: number, y: number, out = 0): V3 => {
  const z = frontZ(y);
  return [x, y, z * Math.sqrt(Math.max(0, 1 - (x / (z / 0.74)) ** 2)) + out];
};

/** A ring of cloth round the trunk between two heights. Stripes, belts and bands of trim. */
export function hoop(s: Sculpt, y0: number, y1: number, paint: Paint, out = 0.004) {
  s.bone(trunk, () => {
    const a = frontZ(y0) / 0.74 + out, b = frontZ(y1) / 0.74 + out;
    s.lathe(0, 0, 0, [[a - 0.012, y0], [a, y0 + 0.003], [b, y1 - 0.003], [b - 0.012, y1]], paint, { seg: 18, flat: 0.74 });
  });
}

/** Rings round both sleeves. */
export function armHoops(s: Sculpt, ys: number[], h: number, paint: Paint, r = 0.066) {
  for (const l of [true, false]) {
    const x = l ? 1 : -1;
    for (const y of ys) s.bone(y > 0.79 ? (l ? B.armL : B.armR) : l ? B.foreL : B.foreR, () => {
      const w = r - (0.97 - y) * 0.02;
      s.lathe(x * (0.215 + (0.99 - y) * 0.08), y, 0, [[w - 0.012, 0], [w, 0.002], [w, h - 0.002], [w - 0.012, h]], paint, { seg: 12 });
    });
  }
}

/** The skirt of a coat, dress or robe, hanging from the waist down to `to`. */
export function skirt(s: Sculpt, to: number, wide: number, paint: Paint, o: { hem?: Paint; top?: number; puff?: number } = {}) {
  const top = o.top ?? 0.67, p = o.puff ?? 0, mid = (top + to) / 2;
  s.bone(skirtSkin, () => {
    s.lathe(0, 0, 0, [[0.19, Math.min(top - 0.06, to + 0.24)], [wide - 0.012, to - 0.008], [wide, to], [(wide + 0.2) / 2 + 0.004, mid], [0.206 + p, 0.56], [0.19 + p, top]], paint, { seg: 22, flat: 0.8, shade: [0.8, 1] });
    if (o.hem) s.lathe(0, 0, 0, [[wide - 0.014, to - 0.014], [wide + 0.008, to - 0.01], [wide + 0.004, to + 0.03], [wide - 0.012, to + 0.036]], o.hem, { seg: 22, flat: 0.8 });
  });
}

/** A flat patch on the chest: pockets and badges. */
export function patch(s: Sculpt, x: number, y: number, w: number, h: number, paint: Paint, out = 0.004) {
  s.bone(trunk, () => s.cloth(4, 2, (u, v) => onChest(x + (u - 0.5) * w, y + (0.5 - v) * h, out), paint, { centre: [0, y, -0.2] }));
}

/** Two flaps of a collar lying open. */
export function lapels(s: Sculpt, paint: Paint, low = 0.86, wide = 0.05) {
  s.bone(B.chest, () => s.both(() => s.cloth(6, 2, (u, v) => {
    const y = 1.045 - u * (1.045 - low), x = 0.078 * (1 - u) + 0.006 + v * wide * Math.sin(Math.min(1, u * 1.3 + 0.12) * Math.PI);
    const q = y > 1.0 ? [x, y, 0.09 + (1.045 - y) * 0.6] as const : onChest(x, y);
    return [q[0], q[1], q[2] + 0.012];
  }, paint)));
}

/** Hood lying on the back of the neck. */
export function hoodDown(s: Sculpt, paint: Paint) {
  s.bone(B.chest, () => {
    s.tube([[0.08, 1.02, 0.1], [0.135, 1.045, 0.0], [0.1, 1.05, -0.12], [0, 1.03, -0.17], [-0.1, 1.05, -0.12], [-0.135, 1.045, 0.0], [-0.08, 1.02, 0.1]], [0.026, 0.036, 0.05, 0.062, 0.05, 0.036, 0.026], paint, { seg: 9, smooth: 16 });
    s.ball(0, 0.985, -0.16, [0.12, 0.085, 0.05], paint, { seg: 11 });
  });
}

/** Shoulder pads on both arms. */
export function pads(s: Sculpt, paint: Paint, r: V3 = [0.09, 0.07, 0.09], trim?: Paint) {
  for (const [b, x] of [[B.armL, 1], [B.armR, -1]] as const) s.bone(b, () => {
    s.at(x * 0.222, 0.985, 0, () => { s.ball(0, 0, 0, r, paint, { seg: 13, to: 0.58 }); if (trim) s.lathe(0, -0.012, 0, [[r[0] - 0.012, -0.008], [r[0] + 0.005, -0.006], [r[0] + 0.005, 0.012], [r[0] - 0.012, 0.016]], trim, { seg: 13, flat: r[2] / r[0] }); }, { rz: -x * 0.28 });
  });
}
