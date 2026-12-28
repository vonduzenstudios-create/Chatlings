import { darker, primary, secondary, skin, type Paint } from '../kit/paint';
import type { Sculpt, V2 } from '../kit/sculpt';
import { B } from './rig';

/** Building blocks for clothes, so that every garment bends with the body the same way. */

const ease = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Follows the hips below the waist and the chest above it. */
export const trunk = (_x: number, y: number): readonly [number, number, number] => [B.hips, B.chest, ease(0.66, 0.82, y)];
/** Follows an arm, bending at the elbow. */
const armSkin = (l: boolean) => (_x: number, y: number) => [l ? B.armL : B.armR, l ? B.foreL : B.foreR, 1 - ease(0.755, 0.825, y)] as const;
/** Follows a leg, bending at the knee. */
export const legSkin = (l: boolean) => (_x: number, y: number) => [l ? B.thighL : B.thighR, l ? B.shinL : B.shinR, 1 - ease(0.295, 0.375, y)] as const;
/** Skirts and coat tails: hang from the hips and are pushed along by the legs. */
export const skirtSkin = (x: number, y: number): readonly [number, number, number] => [B.hips, x >= 0 ? B.thighL : B.thighR, (1 - ease(0.2, 0.62, y)) * 0.75 * ease(0, 0.07, Math.abs(x)) + 0.0];

/** Trunk outline as [half width, height], from the hem up. */
const TORSO: V2[] = [[0.196, 0.55], [0.178, 0.62], [0.167, 0.72], [0.175, 0.84], [0.188, 0.94], [0.17, 1.01], [0.088, 1.06]];

/** The body of a shirt. `puff` makes it thicker, `hem` how far down it goes. */
export function torso(s: Sculpt, paint: Paint, o: { puff?: number; hem?: number; flat?: number; collar?: number } = {}) {
  const puff = o.puff ?? 0, hem = o.hem ?? 0.515;
  const pts: V2[] = [[0, hem], [0.196 + puff * 0.8, hem]];
  for (const [r, y] of TORSO) if (y > hem + 0.02) pts.push([r + puff * (y > 1 ? 0.6 : 1), y]);
  pts.push([0.07, 1.075]);
  s.bone(trunk, () => s.lathe(0, 0, 0, pts, paint, { seg: 18, flat: o.flat ?? 0.74, smooth: true, shade: [0.84, 1.03] }));
}

/** Both sleeves. `to` is where they end: 0.605 is the wrist, 0.8 a short sleeve. */
export function sleeves(s: Sculpt, paint: Paint, o: { r?: number; to?: number; cuff?: Paint; puff?: number; bare?: Paint } = {}) {
  const r = o.r ?? 0.062, to = o.to ?? 0.615;
  for (const l of [true, false]) {
    const x = l ? 1 : -1;
    const ax = (y: number) => x * (0.215 + (0.99 - y) * 0.08);
    s.bone(armSkin(l), () => {
      const ys = [0.97, 0.9, 0.84, 0.79, 0.74, 0.68, 0.615].filter((y) => y > to + 0.01);
      const pts = [...ys, to].map((y) => [ax(y), y, 0] as const);
      const wide = pts.map(([, y]) => r + (o.puff ?? 0) * Math.sin(((0.97 - y) / (0.97 - to)) * Math.PI) - (0.97 - y) * 0.02);
      s.tube(pts, wide, paint, { seg: 10, caps: 'top', shade: [0.88, 1.02] });
      if (to > 0.63 || o.bare) s.tube([[ax(to + 0.03), to + 0.03, 0], [ax(0.72), Math.min(0.72, to), 0], [ax(0.6), 0.6, 0]], [0.047, 0.045, 0.041], o.bare ?? skin(0.97), { seg: 9, caps: 'none' });
      if (o.cuff) { const w = wide[wide.length - 1]; s.lathe(ax(to), to - 0.006, 0, [[w - 0.01, 0], [w + 0.007, 0.002], [w + 0.01, 0.044], [w - 0.006, 0.05]], o.cuff, { seg: 14 }); }
    });
  }
}

/** Trousers. `to` is where they end: 0.1 is the ankle, 0.36 a pair of shorts. */
export function legs(s: Sculpt, paint: Paint, o: { r?: number; to?: number; flare?: number; cuff?: Paint; belt?: Paint } = {}) {
  const r = o.r ?? 0.084, to = o.to ?? 0.09;
  s.bone(B.hips, () => {
    s.ball(0, 0.575, 0, [0.176, 0.09, 0.116], paint, { seg: 16, pow: 2.6, shade: [0.9, 1] });
    if (o.belt && s.mid) s.cyl(0, 0.62, 0, 0.178, 0.176, 0.04, o.belt, { seg: 18, flat: 0.76, bevel: 0.008 });
  });
  for (const l of [true, false]) {
    const x = l ? 1 : -1;
    s.bone(legSkin(l), () => {
      const ys = [0.57, 0.46, 0.39, 0.335, 0.28, 0.19, 0.09].filter((y) => y > to + 0.015);
      const pts = [...ys, to].map((y) => [x * 0.098, y, 0] as const);
      s.tube(pts, pts.map(([, y]) => r - (0.57 - y) * 0.035 + (o.flare ?? 0) * Math.max(0, 1 - (y - to) / 0.25)), paint, { seg: 11, caps: 'flat', shade: [0.86, 1] });
      if (to > 0.13) s.tube([[x * 0.103, to + 0.03, 0], [x * 0.104, Math.min(0.22, to), 0], [x * 0.105, 0.07, 0]], [0.054, 0.05, 0.042], skin(0.97), { seg: 9, caps: 'none' });
      if (o.cuff) s.cyl(x * 0.103, to - 0.004, 0, r * 0.84 + (o.flare ?? 0), r * 0.84 + (o.flare ?? 0) * 0.9, 0.05, o.cuff, { seg: 11, bevel: 0.01 });
    });
  }
}

/** A plain rounded shoe on each foot. */
export function shoes(s: Sculpt, paint: Paint, sole: Paint, o: { top?: number; r?: number; toe?: Paint } = {}) {
  feet(s, (x) => {
    s.ball(x, 0.062, 0.045, [0.068, 0.058, 0.125], paint, { seg: 12, pow: 2.5 });
    s.ball(x, 0.022, 0.047, [0.074, 0.024, 0.133], sole, { seg: 12, pow: 3 });
    if (o.top) s.cyl(x, 0.055, -0.008, o.r ?? 0.066, (o.r ?? 0.066) * 1.04, o.top, paint, { seg: 11, bevel: 0.012 });
    if (o.toe) s.ball(x, 0.056, 0.128, [0.064, 0.049, 0.052], o.toe, { seg: 16 });
  });
}
export function feet(s: Sculpt, fn: (x: number) => void) {
  s.bone(B.footL, () => fn(0.105));
  s.bone(B.footR, () => fn(-0.105));
}

/** The part of a boot above the ankle, which follows the shin. */
export function shins(s: Sculpt, fn: (x: number) => void) {
  for (const x of [0.105, -0.105]) s.bone((_x, y) => [x > 0 ? B.footL : B.footR, x > 0 ? B.shinL : B.shinR, ease(0.07, 0.12, y)], () => fn(x));
}

/** Everyone's own plain clothes, worn when a slot is empty. */
export function plainShirt(s: Sculpt) {
  torso(s, primary());
  sleeves(s, primary(), { to: 0.79 });
  if (s.mid) s.bone(B.chest, () => s.lathe(0, 0, 0, [[0.098, 1.03], [0.094, 1.055], [0.075, 1.06]], primary(0.82), { seg: 14, flat: 0.86 }));
}
export function plainTrousers(s: Sculpt) {
  legs(s, secondary(), { cuff: s.fine ? secondary(0.85) : undefined });
}
export function plainShoes(s: Sculpt) {
  shoes(s, 0x5a4638, 0x2e2a2c);
  if (s.fine) feet(s, (x) => { for (const z of [0.05, 0.08]) s.box(x, 0.105 - (z - 0.05) * 0.35, z, 0.06, 0.012, 0.012, 0xe9dfc8, { bevel: 0.004 }); });
}

export { darker };
