import { TILE } from '../fine/tiles';
import { accent, C, darker, metal, primary, secondary } from '../kit/paint';
import type { Sculpt, V3 } from '../kit/sculpt';
import type { Pelt } from './pelt';
import { fourLegs, Q } from './rig';
import { between, eyes, legs } from './shapes';

/** The animals of the meadow. As with the others, `primary` is the coat and `secondary` the markings. A unicorn has two colours in its mane. */

const INK = 0x26212b, HOOF = 0x4a3d3a;
const coat = primary(), mark = secondary();

const neckBend = (from: number, to: number) => (_x: number, y: number) => [Q.neck, Q.head, Math.min(1, Math.max(0, (y - from) / (to - from)))] as const;
/** Ears that stand out to the sides or up: `at` is the root of the left one. */
function ears(s: Sculpt, [x, y, z]: V3, size: V3, tilt: number, inner?: number) {
  [1, -1].forEach((k, i) => s.bone(i ? Q.earR : Q.earL, () => s.at(k * x, y, z, () => {
    s.ball(0, size[1] * 0.85, 0, size, coat, { seg: 10 });
    if (inner && s.mid) s.ball(0, size[1] * 0.8, size[2] * 0.62, [size[0] * 0.6, size[1] * 0.72, size[2] * 0.6], inner, { seg: 8 });
  }, { rz: -k * tilt, ry: k * 0.2 })));
}

export const RABBIT_RIG = fourLegs({ top: 0.13, side: 0.045, front: 0.075, back: -0.085, knee: 0.075, ankle: 0.02, neck: [0, 0.16, 0.08], head: [0, 0.21, 0.11], ear: [0.03, 0.3, 0.09], tail: [0, 0.15, -0.14], tip: [0, 0.16, -0.17], eyes: [0, 0.255, 0.17], jaw: [0, 0.21, 0.18] });
export function rabbit(s: Sculpt) {
  s.bone(between(Q.body, Q.chest, -0.05, 0.05), () => {
    s.ball(0, 0.145, -0.055, [0.088, 0.095, 0.11], coat, { seg: 14, shade: [0.84, 1.04] });
    s.ball(0, 0.145, 0.05, [0.07, 0.074, 0.08], coat, { seg: 12, shade: [0.86, 1.03] });
    s.ball(0, 0.13, 0.09, [0.05, 0.055, 0.045], mark, { seg: 9 });
  });
  s.bone(neckBend(0.17, 0.22), () => s.tube([[0, 0.16, 0.07], [0, 0.23, 0.115]], [0.055, 0.052], coat, { seg: 9 }));
  s.bone(Q.head, () => {
    s.ball(0, 0.248, 0.122, [0.07, 0.064, 0.074], coat, { seg: 14 });
    s.both(() => s.ball(0.02, 0.226, 0.178, [0.026, 0.021, 0.02], mark, { seg: 8 }));
    s.ball(0, 0.242, 0.194, [0.011, 0.008, 0.007], 0xd98a8f, { seg: 6 });
    if (s.mid) s.box(0, 0.2, 0.19, 0.016, 0.017, 0.006, C.white, { bevel: 0.002 });
  });
  eyes(s, Q.eyes, 0.051, 0.262, 0.158, 0.015, 0.85);
  ears(s, [0.032, 0.292, 0.1], [0.022, 0.09, 0.012], 0.16, 0xe8b0ac);
  s.bone(Q.tail, () => s.ball(0, 0.17, -0.16, 0.036, mark, { seg: 9 }));
  legs(s, RABBIT_RIG, { top: 0.03, knee: 0.021, foot: 0.018, paw: 0.024, paint: coat, sock: coat });
}

export const SHEEP_RIG = fourLegs({ top: 0.36, side: 0.12, front: 0.17, back: -0.19, knee: 0.2, ankle: 0.045, neck: [0, 0.52, 0.24], head: [0, 0.62, 0.35], ear: [0.09, 0.75, 0.36], tail: [0, 0.53, -0.34], tip: [0, 0.5, -0.4], eyes: [0, 0.72, 0.47], jaw: [0, 0.6, 0.48] });
export function sheep(s: Sculpt) {
  const wool = (n: number, at: (i: number) => V3, r: number, seed: number) => { for (let i = 0; i < n; i++) { const [x, y, z] = at(i); s.blob(x, y, z, r, primary(0.97 + (i % 3) * 0.03), { seed: seed + i, detail: 1, lumps: 0.12 }); } };
  s.bone(between(Q.body, Q.chest, -0.1, 0.1), () => {
    s.ball(0, 0.52, -0.02, [0.225, 0.215, 0.32], coat, { seg: 16, shade: [0.8, 1.04] });
    // Curls all over, thickest on the back.
    if (s.mid) for (const [ring, n] of [[-0.24, 7], [-0.08, 8], [0.08, 8], [0.22, 7]] as const) wool(n, (i) => { const a = -2.1 + (i / (n - 1)) * 4.2, k = 1 - Math.abs(ring + 0.01) * 0.7; return [Math.sin(a) * 0.2 * k, 0.53 + Math.cos(a) * 0.19 * k, ring]; }, 0.092, n * 7 + Math.round(ring * 100));
  });
  s.bone(neckBend(0.54, 0.64), () => s.tube([[0, 0.53, 0.2], [0, 0.66, 0.36]], [0.13, 0.1], coat, { seg: 11 }));
  s.bone(Q.head, () => {
    s.ball(0, 0.7, 0.4, [0.098, 0.105, 0.1], mark, { seg: 14 });
    s.at(0, 0.655, 0.47, () => s.ball(0, 0, 0, [0.072, 0.066, 0.1], mark, { seg: 12 }), { rx: 0.35 });
    s.both(() => s.ball(0.022, 0.65, 0.558, [0.01, 0.008, 0.007], INK, { seg: 6 }));
    wool(s.mid ? 6 : 3, (i) => [((i % 3) - 1) * 0.055, 0.785 + (i % 2) * 0.02, 0.345 + Math.floor(i / 3) * 0.055], 0.06, 40);
  });
  eyes(s, Q.eyes, 0.068, 0.712, 0.475, 0.02, 0.6);
  [1, -1].forEach((k, i) => s.bone(i ? Q.earR : Q.earL, () => s.at(k * 0.135, 0.725, 0.37, () => s.ball(0, 0, 0, [0.062, 0.026, 0.034], mark, { seg: 9 }), { rz: -k * 0.35 })));
  s.bone(Q.tail, () => s.ball(0, 0.5, -0.345, [0.05, 0.075, 0.045], coat, { seg: 9 }));
  legs(s, SHEEP_RIG, { top: 0.06, knee: 0.036, foot: 0.03, paw: 0.038, paint: mark, sock: mark, hoof: HOOF });
}

export const GOAT_RIG = fourLegs({ top: 0.42, side: 0.09, front: 0.18, back: -0.22, knee: 0.24, ankle: 0.05, neck: [0, 0.5, 0.21], head: [0, 0.7, 0.32], ear: [0.08, 0.79, 0.31], tail: [0, 0.53, -0.29], tip: [0, 0.6, -0.33], eyes: [0, 0.78, 0.41], jaw: [0, 0.66, 0.42] });
export function goat(s: Sculpt, v: number) {
  const patched = v === 1;
  s.bone(between(Q.body, Q.chest, -0.1, 0.08), () => {
    s.tube([[0, 0.465, -0.26], [0, 0.45, -0.1], [0, 0.45, 0.08], [0, 0.475, 0.2]], [0.12, 0.155, 0.148, 0.125], coat, { seg: 15, smooth: 10, shade: [0.82, 1.04] });
    if (patched && s.mid) { s.ball(0.065, 0.48, -0.1, [0.1, 0.1, 0.12], mark, { seg: 11 }); s.ball(-0.06, 0.5, 0.08, [0.095, 0.085, 0.09], mark, { seg: 11 }); }
    s.ball(0, 0.43, 0.215, [0.075, 0.1, 0.07], mark, { seg: 10 });
  });
  s.bone(neckBend(0.55, 0.68), () => s.tube([[0, 0.49, 0.17], [0, 0.6, 0.265], [0, 0.72, 0.32]], [0.105, 0.078, 0.07], coat, { seg: 11, smooth: 6 }));
  s.bone(Q.head, () => {
    s.ball(0, 0.77, 0.34, [0.09, 0.09, 0.095], coat, { seg: 14 });
    s.at(0, 0.715, 0.43, () => s.ball(0, 0, 0, [0.058, 0.058, 0.11], mark, { seg: 12 }), { rx: 0.42 });
    s.both(() => s.ball(0.02, 0.7, 0.522, [0.01, 0.008, 0.007], INK, { seg: 6 }));
    // Horns that sweep back.
    s.both(() => s.tube([[0.036, 0.84, 0.335], [0.05, 0.93, 0.3], [0.062, 0.98, 0.215], [0.07, 0.965, 0.135]], [0.026, 0.021, 0.015, 0.005], 0xb9a98c, { seg: 8, smooth: s.mid ? 9 : 4 }));
  });
  s.bone(Q.jaw, () => {
    s.ball(0, 0.665, 0.445, [0.04, 0.024, 0.06], mark, { seg: 9 });
    // The beard.
    s.at(0, 0.655, 0.45, () => s.cyl(0, -0.12, 0, 0.006, 0.028, 0.12, coat, { seg: 7, bevel: 0.003 }), { rx: 0.12 });
  });
  eyes(s, Q.eyes, 0.066, 0.785, 0.4, 0.021, 0.75);
  [1, -1].forEach((k, i) => s.bone(i ? Q.earR : Q.earL, () => s.at(k * 0.13, 0.79, 0.31, () => s.ball(0, 0, 0, [0.068, 0.02, 0.034], coat, { seg: 9 }), { rz: -k * 0.25 })));
  s.bone(between(Q.tip, Q.tail, -0.34, -0.3), () => s.tube([[0, 0.51, -0.27], [0, 0.575, -0.32], [0, 0.65, -0.335]], [0.03, 0.038, 0.01], mark, { seg: 8, smooth: 5 }));
  legs(s, GOAT_RIG, { top: 0.056, knee: 0.035, foot: 0.029, paw: 0.038, paint: coat, sock: patched ? mark : coat, hoof: HOOF });
}

export const PIG_RIG = fourLegs({ top: 0.22, side: 0.105, front: 0.16, back: -0.18, knee: 0.13, ankle: 0.035, neck: [0, 0.36, 0.22], head: [0, 0.4, 0.3], ear: [0.08, 0.52, 0.31], tail: [0, 0.4, -0.31], tip: [0, 0.43, -0.35], eyes: [0, 0.47, 0.42], jaw: [0, 0.35, 0.42] });
export function pig(s: Sculpt, v: number) {
  s.bone(between(Q.body, Q.chest, -0.1, 0.1), () => {
    s.ball(0, 0.34, -0.03, [0.19, 0.185, 0.3], coat, { seg: 17, pow: 2.25, shade: [0.84, 1.04] });
    if (v === 1 && s.mid) { s.ball(0.06, 0.4, -0.12, [0.145, 0.135, 0.12], mark, { seg: 12 }); s.ball(-0.075, 0.39, 0.08, [0.125, 0.13, 0.1], mark, { seg: 12 }); }
  });
  s.bone(between(Q.neck, Q.head, 0.2, 0.3), () => s.tube([[0, 0.35, 0.16], [0, 0.4, 0.31]], [0.155, 0.13], coat, { seg: 12 }));
  s.bone(Q.head, () => {
    s.ball(0, 0.425, 0.335, [0.142, 0.132, 0.125], coat, { seg: 16 });
    s.at(0, 0.395, 0.44, () => {
      s.cyl(0, -0.02, 0, 0.066, 0.06, 0.06, mark, { seg: 14, bevel: 0.012 });
      s.both(() => s.ball(0.022, 0.041, 0, [0.012, 0.006, 0.018], darker(0x8a4a4c, 0.1), { seg: 7 }));
    }, { rx: Math.PI / 2 - 0.08 });
  });
  s.bone(Q.jaw, () => s.ball(0, 0.338, 0.41, [0.055, 0.022, 0.05], coat, { seg: 9 }));
  eyes(s, Q.eyes, 0.074, 0.468, 0.43, 0.02, 0.42);
  [1, -1].forEach((k, i) => s.bone(i ? Q.earR : Q.earL, () => s.at(k * 0.085, 0.53, 0.335, () => s.cyl(0, 0, 0, 0.055, 0.008, 0.1, v === 1 && i ? mark : coat, { seg: 8, flat: 0.4, bevel: 0.006 }), { rx: 0.75, rz: -k * 0.35 })));
  s.bone(between(Q.tip, Q.tail, -0.36, -0.32), () => s.tube(Array.from({ length: s.mid ? 13 : 6 }, (_, i, { length } = { length: s.mid ? 13 : 6 }): V3 => { const t = i / (length - 1), a = t * 8; return [Math.sin(a) * 0.028 * Math.min(1, t * 3), 0.4 + (1 - Math.cos(a)) * 0.026 + t * 0.03, -0.31 - t * 0.075]; }), 0.012, mark, { seg: 6 }));
  legs(s, PIG_RIG, { top: 0.06, knee: 0.044, foot: 0.036, paw: 0.041, paint: coat, sock: coat, hoof: HOOF });
}

export const FOX_RIG = fourLegs({ top: 0.31, side: 0.066, front: 0.15, back: -0.17, knee: 0.17, ankle: 0.038, neck: [0, 0.36, 0.16], head: [0, 0.46, 0.23], ear: [0.075, 0.58, 0.23], tail: [0, 0.35, -0.24], tip: [0, 0.33, -0.43], eyes: [0, 0.53, 0.345], jaw: [0, 0.455, 0.35] });
export function fox(s: Sculpt) {
  s.bone(between(Q.body, Q.chest, -0.08, 0.06), () => {
    s.tube([[0, 0.325, -0.2], [0, 0.32, -0.08], [0, 0.315, 0.05], [0, 0.335, 0.15]], [0.09, 0.1, 0.1, 0.098], coat, { seg: 14, smooth: 10, shade: [0.84, 1.04] });
    s.ball(0, 0.3, 0.18, [0.072, 0.09, 0.062], mark, { seg: 11 });
  });
  s.bone(neckBend(0.38, 0.46), () => s.tube([[0, 0.34, 0.14], [0, 0.48, 0.24]], [0.083, 0.072], coat, { seg: 11 }));
  s.bone(Q.head, () => {
    s.ball(0, 0.535, 0.25, [0.125, 0.105, 0.108], coat, { seg: 16, pow: 2.2 });
    s.both(() => s.ball(0.062, 0.503, 0.3, [0.056, 0.05, 0.055], mark, { seg: 10 }));
    // A long, thin snout: white below, red on top.
    s.at(0, 0.497, 0.33, () => s.cyl(0, 0, 0, 0.055, 0.022, 0.13, mark, { seg: 10, bevel: 0.01 }), { rx: Math.PI / 2 + 0.12 });
    s.at(0, 0.518, 0.33, () => s.cyl(0, 0, 0, 0.042, 0.015, 0.118, coat, { seg: 9, bevel: 0.008 }), { rx: Math.PI / 2 + 0.16 });
    s.ball(0, 0.496, 0.462, [0.02, 0.017, 0.015], { c: INK, shine: 0.5 }, { seg: 8 });
  });
  eyes(s, Q.eyes, 0.058, 0.55, 0.34, 0.02, 0.5);
  [1, -1].forEach((k, i) => s.bone(i ? Q.earR : Q.earL, () => s.at(k * 0.078, 0.6, 0.235, () => {
    s.cyl(0, 0, 0, 0.055, 0.006, 0.125, coat, { seg: 8, flat: 0.45, bevel: 0.005 });
    s.cyl(0, 0.082, -0.002, 0.021, 0.004, 0.047, INK, { seg: 7, flat: 0.6, bevel: 0.003 });
    if (s.mid) s.cyl(0, 0.008, 0.013, 0.035, 0.004, 0.08, mark, { seg: 7, flat: 0.4, bevel: 0.003 });
  }, { rz: -k * 0.24, ry: k * 0.25 })));
  s.bone(between(Q.tip, Q.tail, -0.46, -0.36), () => s.tube([[0, 0.34, -0.21], [0, 0.33, -0.32], [0, 0.34, -0.46], [0, 0.38, -0.58]], [0.035, 0.075, 0.095, 0.06], coat, { seg: 11, smooth: 10 }));
  s.bone(Q.tip, () => s.tube([[0, 0.372, -0.555], [0, 0.4, -0.62], [0, 0.43, -0.68]], [0.07, 0.052, 0.008], mark, { seg: 10, smooth: 6 }));
  legs(s, FOX_RIG, { top: 0.05, knee: 0.035, foot: 0.029, paw: 0.036, paint: coat, sock: 0x3b2c2c });
}

export const BEAR_RIG = fourLegs({ top: 0.32, side: 0.115, front: 0.18, back: -0.18, knee: 0.18, ankle: 0.05, neck: [0, 0.48, 0.2], head: [0, 0.6, 0.29], ear: [0.12, 0.83, 0.28], tail: [0, 0.5, -0.31], tip: [0, 0.5, -0.35], eyes: [0, 0.72, 0.45], jaw: [0, 0.6, 0.43] });
export function bear(s: Sculpt) {
  s.bone(between(Q.body, Q.chest, -0.1, 0.1), () => {
    s.ball(0, 0.435, -0.05, [0.195, 0.195, 0.28], coat, { seg: 17, shade: [0.82, 1.04] });
    s.ball(0, 0.46, 0.14, [0.165, 0.17, 0.15], coat, { seg: 14 });
    // The pale patch on its chest.
    if (s.mid) s.ball(0, 0.415, 0.235, [0.09, 0.07, 0.055], mark, { seg: 10 });
  });
  s.bone(neckBend(0.5, 0.62), () => s.tube([[0, 0.47, 0.16], [0, 0.64, 0.28]], [0.145, 0.125], coat, { seg: 12 }));
  s.bone(Q.head, () => {
    s.ball(0, 0.7, 0.31, [0.175, 0.16, 0.15], coat, { seg: 18, pow: 2.15 });
    s.ball(0, 0.65, 0.445, [0.083, 0.066, 0.075], mark, { seg: 13 });
    s.ball(0, 0.683, 0.512, [0.034, 0.024, 0.02], { c: INK, shine: 0.5 }, { seg: 9 });
  });
  s.bone(Q.jaw, () => s.ball(0, 0.603, 0.435, [0.055, 0.024, 0.055], mark, { seg: 9 }));
  eyes(s, Q.eyes, 0.07, 0.728, 0.442, 0.022, 0.38);
  [1, -1].forEach((k, i) => s.bone(i ? Q.earR : Q.earL, () => s.at(k * 0.122, 0.835, 0.285, () => {
    s.ball(0, 0, 0, [0.058, 0.058, 0.03], coat, { seg: 11 });
    if (s.mid) s.ball(0, -0.004, 0.018, [0.036, 0.036, 0.018], mark, { seg: 9 });
  }, { rz: -k * 0.2 })));
  s.bone(Q.tail, () => s.ball(0, 0.48, -0.325, 0.045, coat, { seg: 9 }));
  legs(s, BEAR_RIG, { top: 0.085, knee: 0.068, foot: 0.06, paw: 0.066, paint: coat, sock: coat });
}

export const UNICORN_RIG = fourLegs({ top: 0.68, side: 0.095, front: 0.22, back: -0.26, knee: 0.39, ankle: 0.075, neck: [0, 0.8, 0.25], head: [0, 1.13, 0.4], ear: [0.055, 1.27, 0.37], tail: [0, 0.82, -0.33], tip: [0, 0.68, -0.46], eyes: [0, 1.2, 0.5], jaw: [0, 1.07, 0.53] });
export function unicorn(s: Sculpt) {
  s.bone(between(Q.body, Q.chest, -0.12, 0.1), () => s.tube([[0, 0.74, -0.31], [0, 0.735, -0.12], [0, 0.725, 0.08], [0, 0.765, 0.24]], [0.135, 0.158, 0.155, 0.14], coat, { seg: 16, smooth: 11, shade: [0.86, 1.03] }));
  s.bone(neckBend(0.9, 1.12), () => s.tube([[0, 0.77, 0.2], [0, 0.95, 0.31], [0, 1.15, 0.395]], [0.128, 0.088, 0.078], coat, { seg: 13, smooth: 8 }));
  s.bone(Q.head, () => {
    s.ball(0, 1.185, 0.415, [0.096, 0.1, 0.105], coat, { seg: 15 });
    s.at(0, 1.125, 0.515, () => s.ball(0, 0, 0, [0.066, 0.068, 0.13], coat, { seg: 13 }), { rx: 0.5 });
    s.both(() => s.ball(0.026, 1.095, 0.618, [0.011, 0.009, 0.008], 0xc9a3b5, { seg: 6 }));
    // The horn, with a groove winding up it.
    s.at(0, 1.275, 0.455, () => {
      s.cyl(0, 0, 0, 0.026, 0.002, 0.27, metal(0xf4cf6a), { seg: 10, bevel: 0.003 });
      if (s.mid) s.tube(Array.from({ length: 22 }, (_, i): V3 => { const t = i / 21, a = t * 20, r = 0.026 * (1 - t) + 0.002; return [Math.sin(a) * r, t * 0.255, Math.cos(a) * r]; }), 0.0045, metal(0xfff0c0), { seg: 5 });
    }, { rx: 0.5 });
    // Forelock.
    s.tube([[0, 1.29, 0.38], [0.03, 1.28, 0.47], [0.05, 1.21, 0.515]], [0.035, 0.028, 0.006], mark, { seg: 7, smooth: 6 });
  });
  s.bone(Q.jaw, () => s.ball(0, 1.055, 0.54, [0.042, 0.022, 0.065], coat, { seg: 9 }));
  eyes(s, Q.eyes, 0.074, 1.2, 0.475, 0.025, 0.75);
  ears(s, [0.055, 1.262, 0.375], [0.022, 0.05, 0.016], 0.25, 0xf3c3cf);
  // The mane falls to one side in locks of two colours.
  for (let i = 0; i < (s.mid ? 7 : 4); i++) {
    const t = i / (s.mid ? 6 : 3), y = 1.27 - t * 0.44, z = 0.335 - t * 0.17;
    s.bone(neckBend(0.9, 1.12), () => s.tube([[0, y, z], [0.075, y - 0.02, z - 0.035], [0.105, y - 0.12, z - 0.02], [0.1, y - 0.2, z + 0.01]], [0.03, 0.042, 0.034, 0.006], i % 2 ? accent() : mark, { seg: 7, smooth: s.mid ? 8 : 4 }));
  }
  for (const [i, x] of [-0.03, 0, 0.03].entries()) s.bone(between(Q.tip, Q.tail, -0.47, -0.4), () => s.tube([[0, 0.83, -0.3], [x, 0.82, -0.42], [x * 1.7, 0.66, -0.49], [x * 1.8, 0.44, -0.5], [x, 0.32, -0.55]], [0.03, 0.045, 0.052, 0.04, 0.006], i === 1 ? accent() : mark, { seg: 8, smooth: 10 }));
  legs(s, UNICORN_RIG, { top: 0.074, knee: 0.043, foot: 0.036, paw: 0.05, paint: coat, sock: coat, hoof: metal(0xf4cf6a) });
}


export const BULL_RIG = fourLegs({ top: 0.74, side: 0.27, front: 0.42, back: -0.62, knee: 0.4, ankle: 0.1, neck: [0, 1.12, 0.6], head: [0, 1.22, 0.92], ear: [0.24, 1.38, 0.9], tail: [0, 1.2, -0.9], tip: [0, 0.75, -1.04], eyes: [0, 1.32, 1.12], jaw: [0, 1.04, 1.16] });
/** All shoulders, with a small temper on top. Variant 1 has patches. */
export function bull(s: Pelt, v: number) {
  const nose = v ? 0xe3aaa0 : 0xb99387;
  s.melt(0.13, 0.05, () => {
    s.bone(between(Q.body, Q.chest, -0.3, 0.25), () => {
      // All chest and shoulders, on hips that hardly keep up.
      s.tube([[0, 1.0, -0.8], [0, 0.99, -0.45], [0, 0.96, 0.05], [0, 1.06, 0.48]], [0.32, 0.36, 0.41, 0.47], coat, { smooth: 8 });
      s.ball(0, 1.36, 0.32, [0.33, 0.29, 0.44], coat); s.ball(0, 0.86, 0.66, [0.3, 0.34, 0.26], coat);
      s.both(() => { s.ball(0.3, 1.05, 0.45, [0.2, 0.33, 0.27], coat); s.ball(0.2, 1.14, -0.72, [0.19, 0.24, 0.24], coat); });
    });
    s.bone(neckBend(1.05, 1.3), () => s.tube([[0, 1.18, 0.45], [0, 1.26, 0.72], [0, 1.28, 0.92]], [0.4, 0.33, 0.24], coat));
    s.bone(Q.head, () => {
      s.ball(0, 1.32, 1.0, [0.245, 0.22, 0.22], coat, { pow: 2.4 });
      s.tube([[0, 1.28, 1.08], [0, 1.12, 1.3]], [0.19, 0.15], coat);
      // Heavy brows, and a wide wet nose.
      s.both(() => { s.ball(0.13, 1.42, 1.15, [0.105, 0.05, 0.075], coat); s.ball(0.085, 1.11, 1.38, [0.1, 0.095, 0.085], coat); s.ball(0.2, 1.24, 1.06, [0.07, 0.13, 0.12], coat); });
    });
    [1, -1].forEach((k, i) => s.bone(i ? Q.earR : Q.earL, () => s.tube([[k * 0.22, 1.39, 0.94], [k * 0.33, 1.35, 0.93], [k * 0.44, 1.29, 0.95]], [0.05, 0.085, 0.025], coat)));
    s.bone(between(Q.tip, Q.tail, -1.03, -0.93), () => s.tube([[0, 1.24, -0.86], [0, 1.18, -1.04], [0, 0.8, -1.1], [0, 0.6, -1.08]], [0.06, 0.045, 0.036, 0.05], coat, { smooth: 8 }));
    s.bone(Q.tip, () => s.ball(0, 0.54, -1.08, [0.06, 0.13, 0.06], mark));
    BULL_RIG.legs.forEach(({ bone }, i) => s.limbPart(() => {
      const at = (k: number) => BULL_RIG.joints[bone + k].at, top = at(0), [x, y, z] = at(2), hind = i > 1;
      s.bone(bone, () => { s.tube([top, at(1)], [0.17, 0.105], coat); s.ball(top[0], top[1] - 0.05, top[2] + (hind ? 0.02 : 0), [0.14, 0.26, 0.2], coat); });
      s.bone(bone + 1, () => { s.tube([at(1), [x, y + 0.03, z]], [0.1, 0.07], coat); s.ball(x, y + 0.05, z, [0.09, 0.07, 0.1], coat); });
    }));
    s.patch(() => {
      s.of(TILE.skin, () => { s.ball(0, 1.07, 1.45, [0.24, 0.115, 0.13], nose); [1, -1].forEach((k) => s.ball(k * 0.35, 1.34, 1.02, [0.08, 0.055, 0.07], nose)); });
      s.ball(0, 0.66, 0.1, [0.3, 0.12, 0.75], primary(1.25));
      if (v) {
        s.ball(0.32, 1.2, -0.42, [0.3, 0.27, 0.3], mark); s.ball(-0.36, 0.98, -0.05, [0.24, 0.32, 0.27], mark); s.ball(-0.1, 1.42, -0.62, [0.2, 0.2, 0.16], mark);
        s.ball(0, 1.36, 1.2, [0.075, 0.2, 0.2], mark); s.ball(0, 0.75, 0.78, [0.28, 0.34, 0.3], mark);
        for (const { bone } of BULL_RIG.legs) { const [x, , z] = BULL_RIG.joints[bone].at; s.ball(x, 0.1, z, [0.2, 0.32, 0.24], mark); }
      }
    });
  }, [
    { count: 1500, long: 0.12, wide: 0.045, lift: 0.18, where: (_x, y, z) => (z > 1.12 || y < 0.3 ? 0 : 0.6) },
    // A shaggy hump and beard, and a mop between the horns.
    { count: 1300, long: 0.21, wide: 0.055, lift: 0.3, tips: 0.22, where: (_x, y, z) => (z > 0.1 && z < 0.95 && y > 1.38 ? 1 : z > 0.55 && z < 0.95 && y < 0.95 && y > 0.5 ? 0.9 : z < -1 && y < 0.75 ? 1 : 0), way: (x, y, z) => (y < 0.95 ? [0, -1, 0] : [x * 2.4, -0.45, z > 0.5 ? 0.3 : -1]) },
    { count: 1500, long: 0.17, wide: 0.05, lift: 0.4, tips: 0.25, where: (x, y, z) => (y > 1.45 && z > 0.88 && Math.abs(x) < 0.17 ? 1 : 0), way: (x) => [x * 6, -0.35, 1] },
  ], [[0.152, 1.345, 1.248], 0.12]);
  s.bone(Q.head, () => {
    s.both(() => s.ball(0.07, 1.115, 1.474, [0.036, 0.03, 0.022], INK, { seg: 10 }));
    // A brass ring.
    if (s.mid) s.tube(Array.from({ length: 13 }, (_, i): V3 => { const a = 0.5 + (i / 12) * (Math.PI * 2 - 1); return [Math.sin(a) * 0.064, 1.015 + Math.cos(a) * 0.064, 1.487]; }), 0.0135, metal(0xe9b949), { seg: 8 });
    // Horns: out to the sides, forwards and up, with rings at the root and dark tips.
    s.both(() => {
      const horn: V3[] = [[0.16, 1.47, 0.95], [0.37, 1.51, 0.96], [0.52, 1.6, 1.06], [0.54, 1.79, 1.17]];
      s.of(TILE.wood, () => s.tube(horn, [0.078, 0.066, 0.045, 0.02], 0xf0e6cf, { seg: 13, smooth: s.mid ? 12 : 5 }));
      s.tube([[0.548, 1.72, 1.135], [0.542, 1.79, 1.17], [0.525, 1.86, 1.195]], [0.031, 0.024, 0.004], 0x4b3f38, { seg: 11 });
      if (s.fine) for (const q of [0.2, 0.235, 0.27]) s.at(q, 1.473 + (q - 0.16) * 0.2, 0.953, () => s.lathe(0, 0, 0, [[0.068, -0.012], [0.08, 0], [0.068, 0.012]], 0xd9c9a6, { seg: 14, smooth: true }), { rz: Math.PI / 2 - 0.15 });
    });
  });
  s.bone(Q.jaw, () => s.ball(0, 1.02, 1.29, [0.115, 0.05, 0.13], coat, { seg: 13 }));
  s.bone(Q.eyes, () => s.both(() => s.at(0.152, 1.345, 1.248, () => {
    s.ball(0, 0, 0, [0.056, 0.058, 0.026], INK, { seg: 14 });
    s.ball(0, 0, 0.008, [0.049, 0.051, 0.027], 0xf4ecda, { seg: 14 });
    s.ball(-0.008, -0.006, 0.022, [0.03, 0.033, 0.017], { c: 0x3a211a, shine: 0.4 }, { seg: 12 });
    if (s.mid) s.ball(-0.018, 0.012, 0.036, [0.009, 0.01, 0.005], C.white, { seg: 7 });
    // Brows that mean it.
    if (s.mid) s.at(0, 0.01, 0, () => s.ball(0, 0, 0, [0.066, 0.066, 0.042], primary(0.75), { seg: 14, to: 0.38 }), { rx: 0.5, rz: 0.4 });
  }, { ry: 0.5 })));
  // Hooves, split in two.
  for (const { bone } of BULL_RIG.legs) s.bone(bone + 2, () => { const [x, , z] = BULL_RIG.joints[bone + 2].at; for (const k of s.mid ? [-1, 1] : [0]) s.at(x + k * 0.048, 0, z + 0.035, () => s.cyl(0, 0, 0, s.mid ? 0.064 : 0.11, s.mid ? 0.05 : 0.09, 0.115, { c: HOOF, shine: 0.25 }, { seg: 12, flat: 1.5, bevel: 0.015 }), { ry: k * 0.12 }); });
}
