import { C, type Paint } from '../kit/paint';
import type { Sculpt, V3 } from '../kit/sculpt';
import { headPoint } from './body';
import { HEAD_Y } from './rig';

/** Hats are modelled in place on the head. `rim` is the height below which hair still shows. */
export interface HatShape { build(s: Sculpt): void; rim: number | null }

/** A soft cap that hugs the skull down to `down` at the front, sides and back. */
export function shell(s: Sculpt, paint: Paint, front: number, side: number, back: number, k = 1.1, lift = 0) {
  s.cloth(24, 7, (u, v) => {
    const a = u * Math.PI * 2, c = Math.cos(a);
    const edge = c > 0 ? side + (front - side) * c ** 1.5 : side + (back - side) * (-c);
    const t = Math.min(1, v / 0.92);
    const p = headPoint(a, edge * t, v > 0.95 ? 1.0 : k);
    return [p[0], p[1] + lift * (1 - t * t), p[2]];
  }, paint, { centre: [0, HEAD_Y, 0], closed: true, shade: [0.84, 1.04] });
}
/** Leans everything in `fn` back (negative) or forward around the middle of the head at height y. */
export const tilted = (s: Sculpt, y: number, tilt: number, fn: () => void) => s.at(0, y, 0, () => s.at(0, -y, 0, fn), { rx: tilt });

/** A ring round the head, sitting at height y. */
export function band(s: Sculpt, y: number, h: number, paint: Paint, k = 1.12, tilt = 0) {
  const r = (yy: number) => { const p = headPoint(Math.PI / 2, Math.acos(Math.min(1, Math.max(-1, (yy - HEAD_Y) / 0.28))), k); return p[0]; };
  tilted(s, y, tilt, () => s.lathe(0, 0, 0, [[r(y) - 0.02, y], [r(y), y], [r(y + h), y + h], [r(y + h) - 0.02, y + h]], paint, { seg: 22, flat: 0.95 }));
}
/** A round brim with thickness. */
export const brim = (s: Sculpt, y: number, r0: number, r1: number, droop: number, paint: Paint, t = 0.022) =>
  s.lathe(0, y, 0, [[r0, 0], [(r0 + r1) / 2, -droop * 0.3], [r1, -droop], [r1 + 0.008, -droop + t / 2], [r1, -droop + t], [(r0 + r1) / 2, -droop * 0.3 + t], [r0, t]], paint, { seg: 26, smooth: true, flat: 0.96 });

/** A stiff peak at the front of a cap. */
export function peak(s: Sculpt, paint: Paint, y: number, out: number, dip: number, wide = 1.05) {
  s.cloth(14, 4, (u, v) => {
    const a = (u * 2 - 1) * wide, r = 0.275 + v * out * Math.cos(a * 0.95);
    return [Math.sin(a) * r, y + 0.012 - (r - 0.275) * dip, Math.cos(a) * r * 0.97];
  }, paint);
}

export function feather(s: Sculpt, at: V3, c: number, dark: number, k = 1, lean = -0.35) {
  s.at(at[0], at[1], at[2], () => {
    s.tube([[0, 0, 0], [0.03, 0.2, -0.05], [0.1, 0.4, -0.14]], [0.009, 0.007, 0.003], C.cream, { seg: 5, smooth: 6 });
    for (const [side, col] of [[1, c], [-1, dark]] as const) s.cloth(8, 2, (u, v) => {
      const w = Math.sin(Math.min(1, u * 1.08) * Math.PI) ** 0.7 * 0.062 * (1 + (Math.round(u * 8) % 2) * 0.12);
      return [0.03 * Math.min(1, u * 2) + u * u * 0.08, 0.06 + u * 0.37, -0.04 * u - u * u * 0.12 + side * v * w];
    }, col);
  }, { rz: lean, s: k });
}


/** A flower facing up and outwards. */
export function flower(s: Sculpt, at: V3, turn: number, c: number, r = 0.045, heart: Paint = C.yellow) {
  s.at(at[0], at[1], at[2], () => {
    if (!s.fine) { s.ball(0, 0.01, 0, [r, r * 0.45, r], c, { seg: 7 }); return; }
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; s.ball(Math.sin(a) * r * 0.62, 0.008, Math.cos(a) * r * 0.62, [r * 0.5, r * 0.2, r * 0.5], c, { seg: 7 }); }
    s.ball(0, 0.016, 0, [r * 0.36, r * 0.26, r * 0.36], heart, { seg: 7 });
  }, { ry: turn, rx: 1.0 });
}

/** A five-pointed star standing upright, facing +z. */
export function star(s: Sculpt, x: number, y: number, z: number, r: number, paint: Paint, depth = 0.014) {
  const pts = Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2, k = i % 2 ? r * 0.46 : r; return [Math.sin(a) * k, Math.cos(a) * k] as const; });
  s.slab(x, y, z, pts, depth, paint, { bevel: 0.004 });
}

/** A curved horn. Both horns are made at once. */
export const horns = (s: Sculpt, points: readonly V3[], r: number, paint: Paint) =>
  s.both(() => s.tube(points, points.map((_, i) => r * (1 - (i / (points.length - 1)) * 0.92)), paint, { seg: 9, smooth: 10, shade: [0.82, 1.05] }));

/** A gem set in metal. */
export const gem = (s: Sculpt, x: number, y: number, z: number, r: number, paint: Paint) => s.blob(x, y, z, [r, r * 1.15, r * 0.7], paint, { lumps: 0, facet: true, detail: 0 });
