import { accent, C, darker, Glow, metal, primary, secondary, type Paint } from '../kit/paint';
import type { Sculpt, V3 } from '../kit/sculpt';
import { bigger, coat, flame, glowing, GUMS, HOOF, INK, magic, mark, mouth, neckBend, pulsing, spike, stare, TOOTH } from './magicKit';
import { fourLegs, Q } from './rig';
import { between, legs } from './shapes';

/** The magic creatures of the Wilds that go on four legs, landscape by landscape. Like the people they are caricatures: whatever makes one what it is, is far too big. */

const FACE = { eyes: Q.eyes, head: Q.head };
const sides = (fn: (k: 1 | -1, ear: number) => void) => { fn(1, Q.earL); fn(-1, Q.earR); };
const ring = (n: number, fn: (a: number, i: number) => void) => { for (let i = 0; i < n; i++) fn((i / n) * Math.PI * 2, i); };

// ---- Mumblewood ----------------------------------------------------------------------------

/** A mossy ball with two leaves for ears and a nose that arrives before the rest. */
export const SPROUTLE_RIG = fourLegs({ top: 0.17, side: 0.1, front: 0.09, back: -0.12, knee: 0.1, ankle: 0.03, neck: [0, 0.27, 0.06], head: [0, 0.32, 0.08], ear: [0.012, 0.62, 0.07], tail: [0, 0.28, -0.2], tip: [0, 0.32, -0.27], eyes: [0, 0.43, 0.24], jaw: [0, 0.31, 0.2] });
export function sproutle(s: Sculpt) {
  const wood = 0x8a6242;
  s.bone(between(Q.body, Q.chest, -0.06, 0.06), () => {
    s.ball(0, 0.26, -0.05, [0.185, 0.165, 0.19], coat, { seg: 16, shade: [0.74, 1.04] });
    s.ball(0, 0.225, 0.045, [0.13, 0.12, 0.12], mark, { seg: 12 });
    if (s.mid) for (let i = 0; i < 7; i++) { const a = i * 2.4; s.blob(Math.sin(a) * 0.13, 0.34 + Math.cos(a * 1.7) * 0.035, -0.09 + Math.cos(a) * 0.09, 0.055, primary(i % 2 ? 1.08 : 0.9), { seed: i, detail: 1, lumps: 0.2 }); }
  });
  s.bone(Q.head, () => {
    s.ball(0, 0.42, 0.075, [0.2, 0.165, 0.17], coat, { seg: 18, pow: 2.2, shade: [0.84, 1.06] });
    s.ball(0, 0.365, 0.15, [0.145, 0.085, 0.1], mark, { seg: 13 });
    // The nose, like a turnip that somebody has polished.
    s.ball(0, 0.385, 0.285, [0.07, 0.062, 0.064], 0xe39a76, { seg: 13 });
    if (s.mid) {
      for (let i = 0; i < 9; i++) { const a = i * 2.4; s.blob(Math.sin(a) * 0.115, 0.55 + Math.cos(a) * 0.02, 0.05 + Math.cos(a) * 0.09, 0.05, primary(i % 2 ? 1.1 : 0.92), { seed: i + 20, detail: 1, lumps: 0.2 }); }
      s.both(() => s.ball(0.15, 0.36, 0.17, [0.034, 0.024, 0.02], 0xf0a58c, { seg: 7 }));
    }
    s.tube([[0, 0.55, 0.07], [0.004, 0.6, 0.07], [0, 0.635, 0.07]], [0.022, 0.014, 0.014], 0x6f9a3c, { seg: 7 });
  });
  stare(s, FACE, [0.088, 0.445, 0.212], 0.052, 0.35, { iris: 0x4a7a33, lid: primary(0.8), sleepy: 0.16, cross: -0.15 });
  mouth(s, Q.head, [0, 0.318, 0.245], 0.07, 0.03);
  // Leaves, which it pricks up like ears.
  sides((k, ear) => s.bone(ear, () => s.at(k * 0.01, 0.63, 0.07, () => leaf(s, 0.2, 0.075, magic), { rz: -k * 0.95, ry: k * 0.25 })));
  s.bone(Q.tail, () => s.at(0, 0.28, -0.22, () => leaf(s, 0.13, 0.05, magic), { rx: -0.9 }));
  legs(s, SPROUTLE_RIG, { top: 0.05, knee: 0.043, foot: 0.04, paw: 0.05, paint: wood, sock: wood });
}
/** A fat leaf that grows straight up from here. */
function leaf(s: Sculpt, long: number, wide: number, paint: Paint) {
  s.cloth(6, 4, (u, v) => { const w = Math.sin((0.04 + u * 0.95) * Math.PI) ** 0.75 * wide, t = v * 2 - 1; return [t * w, u * long, -Math.abs(t) * w * -0.35 + u * u * long * 0.22]; }, paint);
  if (s.mid) s.tube([[0, 0, 0], [0, long * 0.5, long * 0.05 + 0.002], [0, long * 0.92, long * 0.19 + 0.002]], [long * 0.045, long * 0.032, 0.001], 0x6f9a3c, { seg: 5 });
}

/** Mostly hat. */
export const CAPLING_RIG = fourLegs({ top: 0.15, side: 0.075, front: 0.06, back: -0.08, knee: 0.09, ankle: 0.028, neck: [0, 0.3, 0.01], head: [0, 0.4, 0.02], ear: [0.3, 0.6, 0.02], tail: [0, 0.22, -0.14], tip: [0, 0.24, -0.18], eyes: [0, 0.41, 0.17], jaw: [0, 0.32, 0.14] });
export function capling(s: Sculpt) {
  const stalk = 0xf6e9d2;
  s.bone(Q.body, () => s.ball(0, 0.21, -0.01, [0.14, 0.135, 0.145], stalk, { seg: 14, shade: [0.78, 1.02] }));
  s.bone(neckBend(0.28, 0.4), () => s.tube([[0, 0.22, 0], [0, 0.36, 0.01], [0, 0.56, 0.01]], [0.13, 0.135, 0.115], stalk, { seg: 15, smooth: 5 }));
  s.bone(Q.head, () => {
    s.at(0, 0.5, 0.0, () => {
      // Dome, brim and gills.
      s.lathe(0, 0, 0, [[0.1, 0.07], [0.2, 0.035], [0.33, -0.015], [0.375, -0.012], [0.392, 0.03], [0.36, 0.115], [0.285, 0.215], [0.17, 0.3], [0.06, 0.335], [0, 0.34]], coat, { seg: 26, smooth: true, shade: [0.8, 1.06] });
      if (s.mid) ring(s.fine ? 22 : 12, (a) => s.at(0, 0, 0, () => s.sheet([0, 0.045, 0.12], [0, 0.066, 0.12], [0, 0.012, 0.35], [0, -0.022, 0.35], 0xe9c9a4), { ry: a }));
      // Warts, bigger towards the top.
      const spots: [number, number, number][] = [[0.3, 0.45, 0.075], [2.3, 0.55, 0.062], [4.2, 0.4, 0.08], [1.25, 0.8, 0.05], [3.3, 0.86, 0.046], [5.4, 0.8, 0.055], [0, 0.02, 0.06]];
      spots.forEach(([a, k, r]) => { const d = 0.385 * Math.sin(k * 1.45), y = 0.34 * Math.cos(k * 1.42) + 0.002; s.at(Math.sin(a) * d, y, Math.cos(a) * d, () => s.ball(0, 0, 0, [r, r * 0.36, r], mark, { seg: 10 }), { ry: a, rx: k * 1.35 }); });
    }, { rx: -0.14 });
    if (s.mid) s.both(() => s.ball(0.092, 0.352, 0.112, [0.026, 0.018, 0.012], 0xf0a58c, { seg: 7 }));
    s.ball(0, 0.375, 0.148, [0.02, 0.016, 0.016], 0xe3a183, { seg: 8 });
  });
  stare(s, FACE, [0.055, 0.42, 0.118], 0.04, 0.3);
  mouth(s, Q.head, [0, 0.33, 0.142], 0.028, 0.012, 0.006);
  s.bone(Q.tail, () => s.ball(0, 0.23, -0.15, 0.035, stalk, { seg: 8 }));
  legs(s, CAPLING_RIG, { top: 0.05, knee: 0.043, foot: 0.042, paw: 0.05, paint: stalk, sock: stalk });
}

/** A stag that grew instead of being born. */
export const THORNBUCK_RIG = fourLegs({ top: 0.66, side: 0.125, front: 0.25, back: -0.3, knee: 0.36, ankle: 0.06, neck: [0, 0.8, 0.28], head: [0, 1.06, 0.42], ear: [0.1, 1.17, 0.4], tail: [0, 0.82, -0.4], tip: [0, 0.86, -0.47], eyes: [0, 1.13, 0.52], jaw: [0, 1.02, 0.52] });
export function thornbuck(s: Sculpt) {
  const leafy = (x: number, y: number, z: number, r: number, i: number) => s.blob(x, y, z, r, accent(0.88 + (i % 3) * 0.1), { seed: i, detail: 1, lumps: 0.22, facet: true });
  s.bone(between(Q.body, Q.chest, -0.12, 0.12), () => {
    s.tube([[0, 0.79, -0.36], [0, 0.76, -0.12], [0, 0.755, 0.1], [0, 0.8, 0.29]], [0.16, 0.185, 0.205, 0.185], coat, { seg: 13, smooth: 9, shade: [0.76, 1.05] });
    // Bark in long plates.
    if (s.mid) ring(9, (a, i) => s.tube([[Math.sin(a) * 0.165, 0.79 + Math.cos(a) * 0.165, -0.33], [Math.sin(a) * 0.195, 0.76 + Math.cos(a) * 0.195, -0.05], [Math.sin(a) * 0.195, 0.78 + Math.cos(a) * 0.195, 0.24]], [0.012, 0.028 + (i % 2) * 0.01, 0.012], primary(i % 2 ? 0.78 : 1.14), { seg: 5, smooth: 4 }));
  });
  s.bone(neckBend(0.85, 1.02), () => {
    s.tube([[0, 0.8, 0.24], [0, 0.94, 0.35], [0, 1.09, 0.42]], [0.16, 0.115, 0.095], coat, { seg: 11, smooth: 6 });
    // A ruff of leaves.
    for (let i = 0; i < (s.mid ? 13 : 5); i++) { const a = i * 2.4, t = (i % 4) / 3.4; leafy(Math.sin(a) * (0.17 - t * 0.05), 0.79 + t * 0.17 + Math.cos(a) * 0.035, 0.29 + t * 0.09 + Math.cos(a) * 0.09, 0.1 - t * 0.02, i); }
  });
  bigger(s, [0, 1.06, 0.42], 1.28, () => {
    s.bone(Q.head, () => {
      s.ball(0, 1.12, 0.44, [0.115, 0.11, 0.125], coat, { seg: 14 });
      s.at(0, 1.075, 0.5, () => s.tube([[0, 0, 0], [0, -0.005, 0.12], [0, -0.01, 0.2]], [0.08, 0.066, 0.07], coat, { seg: 11 }), { rx: 0.16 });
      s.ball(0, 1.055, 0.74, [0.055, 0.042, 0.03], INK, { seg: 10 });
      if (s.mid) s.ball(0, 1.215, 0.47, [0.07, 0.03, 0.09], accent(0.9), { seg: 8 });
      // Branches for antlers.
      s.both((k) => {
        const main: V3[] = [[0.06, 1.2, 0.4], [0.15, 1.31, 0.33], [0.3, 1.38, 0.27], [0.36, 1.55, 0.25]];
        s.tube(main, [0.038, 0.034, 0.027, 0.012], mark, { seg: 7, smooth: 7 });
        s.tube([[0.13, 1.29, 0.345], [0.13, 1.4, 0.42], [0.17, 1.47, 0.47]], [0.025, 0.02, 0.008], mark, { seg: 6 });
        s.tube([[0.26, 1.365, 0.285], [0.42, 1.38, 0.3], [0.51, 1.46, 0.3]], [0.024, 0.02, 0.008], mark, { seg: 6 });
        s.tube([[0.2, 1.34, 0.31], [0.19, 1.47, 0.24], [0.2, 1.55, 0.2]], [0.022, 0.017, 0.007], mark, { seg: 6 });
        ([[0.36, 1.55, 0.25, 0.1], [0.17, 1.47, 0.47, 0.075], [0.51, 1.47, 0.3, 0.085], [0.2, 1.56, 0.2, 0.08]] as const).forEach(([x, y, z, r], i) => leafy(x, y, z, r, i + (k > 0 ? 40 : 50)));
      });
      // Somebody lives there.
      if (s.mid) s.at(0, 1.225, 0.38, () => {
        s.lathe(0, 0, 0, [[0.03, 0], [0.085, 0.02], [0.1, 0.06], [0.078, 0.062], [0.05, 0.03], [0, 0.028]], 0xa98554, { seg: 11 });
        for (const a of [0, 2.1, 4.2]) s.ball(Math.sin(a) * 0.032, 0.06, Math.cos(a) * 0.032, [0.025, 0.032, 0.025], 0x9fd6e8, { seg: 7 });
      });
    });
    s.bone(Q.jaw, () => s.ball(0, 1.015, 0.62, [0.05, 0.025, 0.09], mark, { seg: 9 }));
    stare(s, FACE, [0.085, 1.145, 0.515], 0.038, 0.7, { iris: 0x4f8a3c, lid: primary(0.78), sleepy: 0.18 });
    sides((k, ear) => s.bone(ear, () => s.at(k * 0.1, 1.17, 0.4, () => leaf(s, 0.17, 0.05, magic), { rz: -k * 1.35, ry: -k * 0.3 })));
  });
  s.bone(Q.tail, () => leafy(0, 0.84, -0.43, 0.09, 70));
  legs(s, THORNBUCK_RIG, { top: 0.075, knee: 0.037, foot: 0.03, paw: 0.05, paint: coat, sock: mark, hoof: HOOF });
}

// ---- The Brrrlands ---------------------------------------------------------------------------

/** Ninety percent fluff. */
export const FLURRIT_RIG = fourLegs({ top: 0.14, side: 0.08, front: 0.09, back: -0.09, knee: 0.08, ankle: 0.025, neck: [0, 0.24, 0.07], head: [0, 0.29, 0.1], ear: [0.055, 0.45, 0.1], tail: [0, 0.24, -0.2], tip: [0, 0.25, -0.26], eyes: [0, 0.37, 0.25], jaw: [0, 0.29, 0.24] });
export function flurrit(s: Sculpt) {
  const tuft = (x: number, y: number, z: number, r: number, i: number) => s.blob(x, y, z, r, primary(0.96 + (i % 3) * 0.04), { seed: i, detail: 1, lumps: 0.2 });
  s.bone(between(Q.body, Q.chest, -0.06, 0.06), () => {
    s.ball(0, 0.215, -0.02, [0.205, 0.185, 0.215], coat, { seg: 16, shade: [0.8, 1.04] });
    if (s.mid) for (let i = 0; i < 16; i++) { const h = 1 - (i / 15) * 1.7, d = Math.sqrt(Math.max(0, 1 - h * h)), a = i * 2.4; tuft(Math.sin(a) * d * 0.165, 0.215 + h * 0.13, -0.02 + Math.cos(a) * d * 0.175, 0.075, i); }
  });
  s.bone(Q.head, () => {
    s.ball(0, 0.355, 0.115, [0.15, 0.13, 0.13], coat, { seg: 17 });
    s.both(() => { tuft(0.125, 0.31, 0.12, 0.062, 30); s.ball(0.036, 0.312, 0.228, [0.046, 0.036, 0.034], mark, { seg: 9 }); });
    s.ball(0, 0.34, 0.255, [0.02, 0.014, 0.013], 0x5b8fd0, { seg: 8 });
    if (s.mid) { s.box(0, 0.262, 0.245, 0.032, 0.034, 0.01, TOOTH, { bevel: 0.004 }); tuft(0, 0.475, 0.12, 0.05, 40); }
  });
  stare(s, FACE, [0.078, 0.385, 0.205], 0.042, 0.45, { iris: 0x3f7ec8 });
  // Ears that froze standing up.
  sides((k, ear) => s.bone(ear, () => s.at(k * 0.06, 0.45, 0.1, () => {
    s.ball(0, 0.1, 0, [0.042, 0.125, 0.028], coat, { seg: 10 });
    s.ball(0, 0.1, 0.014, [0.026, 0.095, 0.02], mark, { seg: 8 });
    spike(s, [0, 0.17, 0], [0, 0.29, -0.012], 0.028, { ...accent(), glow: Glow.ice, shine: 0.6 });
    if (s.mid) { spike(s, [0.024, 0.15, 0], [0.058, 0.215, -0.01], 0.016, { ...accent(), shine: 0.6 }); spike(s, [-0.024, 0.14, 0], [-0.05, 0.195, -0.01], 0.014, { ...accent(), shine: 0.6 }); }
  }, { rz: -k * 0.3 })));
  s.bone(Q.tail, () => { s.ball(0, 0.25, -0.235, 0.075, mark, { seg: 10 }); if (s.mid) for (let i = 0; i < 4; i++) tuft(Math.sin(i * 1.6) * 0.045, 0.25 + Math.cos(i * 1.6) * 0.045, -0.25, 0.045, 50 + i); });
  legs(s, FLURRIT_RIG, { top: 0.05, knee: 0.04, foot: 0.038, paw: 0.052, paint: coat, sock: mark });
}

/** A haystack in winter, with horns. */
export const SHIVERYAK_RIG = fourLegs({ top: 0.42, side: 0.16, front: 0.24, back: -0.27, knee: 0.24, ankle: 0.06, neck: [0, 0.68, 0.3], head: [0, 0.7, 0.46], ear: [0.19, 0.82, 0.44], tail: [0, 0.74, -0.42], tip: [0, 0.55, -0.48], eyes: [0, 0.78, 0.62], jaw: [0, 0.6, 0.62] });
export function shiveryak(s: Sculpt) {
  const lock = (a: V3, b: V3, r: number, i: number) => s.tube([a, [(a[0] + b[0]) / 2 + Math.sign(a[0]) * 0.03, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], b], [r, r * 1.05, r * 0.12], primary(0.86 + ((i * 7) % 5) * 0.06), { seg: 6, smooth: s.fine ? 4 : 0 });
  s.bone(between(Q.body, Q.chest, -0.12, 0.14), () => {
    s.ball(0, 0.7, -0.04, [0.29, 0.3, 0.42], coat, { seg: 16, shade: [0.72, 1.04] });
    s.ball(0, 0.86, 0.14, [0.22, 0.2, 0.24], coat, { seg: 12 });
    // Hair down to the snow, in two layers.
    const n = s.fine ? 11 : s.mid ? 7 : 4;
    s.both((k) => {
      for (let i = 0; i < n; i++) {
        const z = -0.38 + (i / (n - 1)) * 0.68;
        lock([0.24, 0.72, z], [0.33 + (i % 2) * 0.02, 0.17 + ((i * 5) % 3) * 0.025, z + 0.01], 0.075, i + (k > 0 ? 0 : 3));
        if (s.mid) lock([0.17, 0.94 - Math.abs(z) * 0.2, z], [0.34, 0.47 + ((i * 3) % 4) * 0.02, z - 0.015], 0.07, i + 5);
      }
      if (s.mid) for (let i = 0; i < 3; i++) lock([0.05 + i * 0.075, 0.76, -0.4 + i * 0.02], [0.06 + i * 0.09, 0.22 + i * 0.02, -0.5 + i * 0.03], 0.075, i);
    });
    // Snow that never melts.
    if (s.mid) for (const [x, z, r] of [[0, 0.12, 0.15], [0.08, -0.14, 0.12], [-0.09, -0.08, 0.11]] as const) s.ball(x, 0.985 - Math.abs(z + 0.1) * 0.12, z, [r, 0.055, r * 1.1], C.white, { seg: 9 });
  });
  s.bone(between(Q.neck, Q.head, 0.34, 0.46), () => s.tube([[0, 0.74, 0.24], [0, 0.74, 0.48]], [0.24, 0.19], coat, { seg: 12 }));
  s.bone(Q.head, () => {
    s.ball(0, 0.75, 0.5, [0.185, 0.18, 0.16], coat, { seg: 14 });
    s.ball(0, 0.655, 0.63, [0.135, 0.11, 0.115], mark, { seg: 14, pow: 2.3 });
    s.both(() => s.ball(0.05, 0.69, 0.735, [0.026, 0.02, 0.012], INK, { seg: 7 }));
    // A fringe right over the eyes.
    for (let i = 0; i < (s.mid ? 7 : 3); i++) { const t = i / (s.mid ? 6 : 2) * 2 - 1; lock([t * 0.07, 0.93, 0.5], [t * 0.17, 0.765 + Math.abs(t) * 0.02, 0.675 - Math.abs(t) * 0.08], 0.055, i); }
    // Horns of ice.
    s.both(() => {
      s.tube([[0.13, 0.86, 0.47], [0.3, 0.88, 0.47], [0.42, 0.99, 0.5], [0.41, 1.17, 0.53], [0.36, 1.29, 0.53]], [0.062, 0.06, 0.05, 0.032, 0.004], { ...accent(), glow: Glow.ice, shine: 0.6 }, { seg: 9, smooth: 10 });
      if (s.mid) for (const x of [0.22, 0.3]) spike(s, [x, 0.84, 0.47], [x + 0.005, 0.72 + (x - 0.2) * 0.4, 0.47], 0.018, { ...accent(1.05), shine: 0.6 });
    });
    if (s.mid) for (const [x, l] of [[-0.05, 0.1], [0, 0.15], [0.05, 0.08]]) spike(s, [x, 0.58, 0.69], [x, 0.58 - l, 0.69], 0.02, { ...accent(1.05), shine: 0.6 });
  });
  stare(s, FACE, [0.092, 0.762, 0.625], 0.04, 0.35, { iris: 0x4b77a8, lid: primary(0.8), sleepy: 0.28 });
  s.bone(Q.jaw, () => s.ball(0, 0.575, 0.6, [0.095, 0.035, 0.09], mark, { seg: 10 }));
  sides((k, ear) => s.bone(ear, () => s.at(k * 0.21, 0.79, 0.46, () => s.ball(0, 0, 0, [0.085, 0.035, 0.05], coat, { seg: 9 }), { rz: k * 0.45 })));
  s.bone(between(Q.tip, Q.tail, -0.48, -0.42), () => s.tube([[0, 0.76, -0.42], [0, 0.6, -0.5], [0, 0.42, -0.52]], [0.035, 0.05, 0.02], coat, { seg: 7, smooth: 5 }));
  legs(s, SHIVERYAK_RIG, { top: 0.1, knee: 0.075, foot: 0.062, paw: 0.08, paint: primary(0.8), sock: primary(0.7), hoof: HOOF });
}

/** A bear that slept through an ice age, and took some of it along. */
export const GRIZZICLE_RIG = fourLegs({ top: 0.44, side: 0.22, front: 0.27, back: -0.3, knee: 0.25, ankle: 0.06, neck: [0, 0.76, 0.32], head: [0, 0.78, 0.5], ear: [0.16, 0.99, 0.46], tail: [0, 0.68, -0.48], tip: [0, 0.68, -0.54], eyes: [0, 0.88, 0.68], jaw: [0, 0.69, 0.62] });
export function grizzicle(s: Sculpt) {
  const ice: Paint = { ...accent(), glow: Glow.ice, shine: 0.7 };
  s.bone(between(Q.body, Q.chest, -0.14, 0.14), () => {
    s.ball(0, 0.66, -0.14, [0.35, 0.34, 0.37], coat, { seg: 17, shade: [0.74, 1.04] });
    s.ball(0, 0.73, 0.17, [0.37, 0.35, 0.3], coat, { seg: 17, shade: [0.78, 1.04] });
    s.ball(0, 0.58, 0.31, [0.23, 0.22, 0.17], mark, { seg: 11 });
    // A glacier along its back.
    const crags: [number, number, number, number][] = [[0, 0.22, 0.34, 0.1], [0.12, 0.1, 0.27, 0.085], [-0.13, 0.12, 0.25, 0.08], [0.02, -0.05, 0.36, 0.105], [0.14, -0.16, 0.24, 0.08], [-0.13, -0.12, 0.27, 0.085], [-0.02, -0.28, 0.28, 0.09], [0.1, -0.38, 0.17, 0.06], [-0.1, -0.36, 0.18, 0.06]];
    crags.forEach(([x, z, h, r], i) => { if (s.mid || i % 2 === 0) spike(s, [x * 1.1, 0.9, z], [x * 2.1, 0.96 + h - Math.abs(x) * 0.5, z - 0.12], r, ice, 5); });
  });
  s.bone(between(Q.neck, Q.head, 0.36, 0.5), () => s.tube([[0, 0.78, 0.24], [0, 0.82, 0.52]], [0.3, 0.25], coat, { seg: 13 }));
  s.bone(Q.head, () => {
    s.ball(0, 0.85, 0.52, [0.25, 0.215, 0.205], coat, { seg: 18, pow: 2.2 });
    s.ball(0, 0.77, 0.69, [0.135, 0.095, 0.13], mark, { seg: 14, pow: 2.3 });
    s.ball(0, 0.82, 0.81, [0.055, 0.038, 0.032], INK, { seg: 10 });
    if (s.mid) s.both(() => { s.blob(0.21, 0.78, 0.5, 0.1, primary(0.95), { seed: 3, detail: 1, lumps: 0.2 }); spike(s, [0.2, 0.73, 0.52], [0.23, 0.58, 0.53], 0.035, ice, 5); });
    // Heavy brows.
    s.both(() => s.at(0.108, 0.955, 0.7, () => s.ball(0, 0, 0, [0.085, 0.026, 0.045], primary(0.7), { seg: 8 }), { rz: 0.3 }));
  });
  s.bone(Q.jaw, () => {
    s.ball(0, 0.69, 0.66, [0.125, 0.05, 0.14], coat, { seg: 12 });
    s.both(() => spike(s, [0.075, 0.7, 0.755], [0.082, 0.81, 0.775], 0.022, TOOTH));
  });
  stare(s, FACE, [0.105, 0.885, 0.7], 0.052, 0.32, { iris: 0x49a6d8, lid: primary(0.85), sleepy: 0.22, cross: 0.3 });
  sides((k, ear) => s.bone(ear, () => s.at(k * 0.18, 1.03, 0.47, () => { s.ball(0, 0, 0, [0.072, 0.075, 0.035], coat, { seg: 11 }); if (s.mid) s.ball(0, -0.005, 0.02, [0.045, 0.047, 0.025], mark, { seg: 8 }); }, { rz: -k * 0.4 })));
  s.bone(Q.tail, () => s.ball(0, 0.7, -0.51, 0.07, coat, { seg: 9 }));
  legs(s, GRIZZICLE_RIG, { top: 0.15, knee: 0.12, foot: 0.105, paw: 0.13, paint: coat, sock: primary(0.86) });
  if (s.mid) GRIZZICLE_RIG.legs.slice(0, 2).forEach(({ bone }) => s.bone(bone + 2, () => { const [x, , z] = GRIZZICLE_RIG.joints[bone + 2].at; for (const d of [-0.07, 0, 0.07]) spike(s, [x + d, 0.07, z + 0.18], [x + d * 1.2, 0.015, z + 0.28], 0.024, ice, 5); }));
}

/** The night sky in the shape of an oryx. */
export const AURORYX_RIG = fourLegs({ top: 0.7, side: 0.12, front: 0.27, back: -0.32, knee: 0.38, ankle: 0.06, neck: [0, 0.86, 0.3], head: [0, 1.16, 0.44], ear: [0.09, 1.28, 0.4], tail: [0, 0.9, -0.42], tip: [0, 0.8, -0.62], eyes: [0, 1.22, 0.54], jaw: [0, 1.1, 0.54] });
export function auroryx(s: Sculpt) {
  const star = (x: number, y: number, z: number, r: number) => s.ball(x, y, z, r, { c: 0xffffff, glow: Glow.always }, { seg: 5 });
  /** The northern lights, hanging from a line in the air. */
  const veil = (line: V3[], drop: V3, waves: number) => {
    const at = (u: number): V3 => { const f = u * (line.length - 1), i = Math.min(line.length - 2, Math.floor(f)), t = f - i; return [0, 1, 2].map((k) => line[i][k] + (line[i + 1][k] - line[i][k]) * t) as unknown as V3; };
    const band = (from: number, to: number, paint: Paint) => s.cloth(14, 1, (u, v) => { const [x, y, z] = at(u), t = from + (to - from) * v, w = Math.sin(u * waves + t * 1.5) * 0.045 * (0.3 + t); return [x + drop[0] * t + w, y + drop[1] * t * (0.8 + 0.2 * Math.sin(u * waves * 1.7)), z + drop[2] * t]; }, paint);
    band(0, 0.36, glowing());
    band(0.36, 0.7, { c: 0x4fb8f0, glow: Glow.always });
    band(0.7, 1, { c: 0x8a6ff0, glow: Glow.always });
  };
  s.bone(between(Q.body, Q.chest, -0.12, 0.12), () => {
    s.tube([[0, 0.87, -0.38], [0, 0.83, -0.14], [0, 0.83, 0.1], [0, 0.88, 0.3]], [0.16, 0.18, 0.19, 0.17], coat, { seg: 16, smooth: 10, shade: [0.8, 1.05] });
    if (s.mid) for (let i = 0; i < 26; i++) { const a = i * 2.4, z = -0.36 + (i / 25) * 0.62; star(Math.sin(a) * 0.186, 0.84 + Math.cos(a) * 0.182, z, 0.006 + (i % 4) * 0.003); }
  });
  s.bone(neckBend(0.92, 1.12), () => {
    s.tube([[0, 0.86, 0.26], [0, 1.02, 0.37], [0, 1.18, 0.43]], [0.145, 0.1, 0.085], coat, { seg: 12, smooth: 6 });
    veil([[0, 1.33, 0.36], [0, 1.22, 0.32], [0, 1.08, 0.25], [0, 0.99, 0.14]], [0, 0.05, -0.36], 9);
    if (s.mid) for (const k of [1, -1]) veil([[k * 0.05, 1.29, 0.36], [k * 0.09, 1.16, 0.32], [k * 0.12, 1.0, 0.25]], [k * 0.1, -0.24, -0.14], 7);
  });
  bigger(s, [0, 1.16, 0.44], 1.3, () => {
    s.bone(Q.head, () => {
      s.ball(0, 1.215, 0.45, [0.1, 0.1, 0.115], coat, { seg: 14 });
      s.at(0, 1.18, 0.52, () => { s.tube([[0, 0, 0], [0, -0.01, 0.12], [0, -0.012, 0.2]], [0.075, 0.056, 0.05], mark, { seg: 11 }); s.ball(0, 0.012, 0.225, [0.036, 0.026, 0.018], INK, { seg: 8 }); }, { rx: 0.3 });
      s.ball(0, 1.25, 0.55, [0.022, 0.03, 0.012], { c: 0xffffff, glow: Glow.always }, { seg: 8 });
      // Two long horns, with stars between them.
      s.both(() => {
        s.tube([[0.045, 1.29, 0.42], [0.1, 1.46, 0.34], [0.17, 1.66, 0.22], [0.2, 1.76, 0.12]], [0.028, 0.024, 0.015, 0.003], glowing(), { seg: 8, smooth: 8 });
        if (s.mid) for (const t of [0.12, 0.26, 0.4]) s.at(0.052 + t * 0.2, 1.31 + t * 0.4, 0.41 - t * 0.17, () => s.lathe(0, 0, 0, [[0.03 - t * 0.012, -0.008], [0.037 - t * 0.012, 0], [0.03 - t * 0.012, 0.008]], mark, { seg: 9 }), { rx: -0.45, rz: -0.3 });
      });
      if (s.mid) ([[0, 1.5, 0.34, 0.022], [0.05, 1.62, 0.26, 0.014], [-0.06, 1.6, 0.25, 0.016], [0, 1.7, 0.2, 0.012]] as const).forEach(([x, y, z, r]) => star(x, y, z, r));
    });
    s.bone(Q.jaw, () => s.ball(0, 1.09, 0.6, [0.04, 0.022, 0.08], mark, { seg: 8 }));
    stare(s, FACE, [0.075, 1.235, 0.52], 0.034, 0.75, { iris: 0x7af0c0, white: INK, lid: primary(0.85), sleepy: 0.14 });
    sides((k, ear) => s.bone(ear, () => s.at(k * 0.14, 1.28, 0.4, () => { s.ball(0, 0, 0, [0.085, 0.03, 0.022], coat, { seg: 9 }); }, { rz: k * 0.3 })));
  });
  s.bone(between(Q.tip, Q.tail, -0.6, -0.42), () => { s.tube([[0, 0.93, -0.38], [0, 0.94, -0.52]], [0.04, 0.025], coat, { seg: 8 }); veil([[0, 0.96, -0.44], [0, 0.9, -0.58], [0, 0.72, -0.7], [0, 0.5, -0.74]], [0.04, -0.1, -0.24], 8); });
  legs(s, AURORYX_RIG, { top: 0.08, knee: 0.042, foot: 0.032, paw: 0.048, paint: coat, sock: mark, hoof: glowing() });
}

// ---- Grumble Gulch ---------------------------------------------------------------------------

/** A lump of coal that thinks it is a dog. */
export const CINDERPUG_RIG = fourLegs({ top: 0.2, side: 0.105, front: 0.12, back: -0.15, knee: 0.12, ankle: 0.035, neck: [0, 0.32, 0.13], head: [0, 0.36, 0.17], ear: [0.12, 0.52, 0.17], tail: [0, 0.37, -0.21], tip: [0, 0.46, -0.24], eyes: [0, 0.42, 0.32], jaw: [0, 0.3, 0.26] });
export function cinderpug(s: Sculpt) {
  const crack = (points: V3[], r = 0.011) => s.mid && s.tube(points, [r * 0.3, ...points.slice(2).map(() => r), r * 0.3], glowing(), { seg: 5 });
  s.bone(between(Q.body, Q.chest, -0.08, 0.08), () => {
    s.blob(0, 0.3, -0.06, [0.17, 0.155, 0.19], coat, { seed: 4, detail: 1, lumps: 0.1, facet: true });
    s.blob(0, 0.31, 0.08, [0.18, 0.165, 0.15], coat, { seed: 9, detail: 1, lumps: 0.1, facet: true });
    s.both((k) => {
      crack([[0.05, 0.47, 0.02], [0.115, 0.43, 0.0], [0.155, 0.36, -0.04], [0.175, 0.3, -0.02], [0.17, 0.23, -0.05]]);
      crack([[0.155, 0.36, -0.04], [0.15, 0.35, -0.12], [0.12, 0.36, -0.19]], 0.009);
      crack([[0.17, 0.31, 0.01], [0.185, 0.3, 0.09], [0.15, 0.25 + k * 0.01, 0.17]], 0.009);
    });
  });
  s.bone(Q.head, () => {
    s.ball(0, 0.415, 0.18, [0.19, 0.165, 0.145], coat, { seg: 17, pow: 2.5 });
    // Squashed flat, with folds.
    s.ball(0, 0.355, 0.295, [0.11, 0.07, 0.05], mark, { seg: 13 });
    s.ball(0, 0.392, 0.343, [0.032, 0.023, 0.018], INK, { seg: 9 });
    if (s.mid) for (const [y, w] of [[0.475, 0.075], [0.505, 0.055]]) s.tube([[-w, y - 0.018, 0.288], [0, y, 0.318], [w, y - 0.018, 0.288]], [0.008, 0.015, 0.008], primary(0.7), { seg: 6, smooth: 5 });
    crack([[0.03, 0.575, 0.17], [0.09, 0.54, 0.24], [0.16, 0.5, 0.24], [0.185, 0.43, 0.2]]);
  });
  s.bone(Q.jaw, () => {
    s.ball(0, 0.3, 0.27, [0.095, 0.035, 0.07], mark, { seg: 11 });
    s.both(() => spike(s, [0.05, 0.31, 0.318], [0.053, 0.355, 0.334], 0.013, TOOTH, 5));
    // Hot inside.
    if (s.mid) s.ball(0, 0.322, 0.3, [0.06, 0.012, 0.04], glowing(), { seg: 8 });
  });
  stare(s, FACE, [0.098, 0.425, 0.285], 0.054, 0.42, { iris: 0xf08a2a, lid: primary(0.8), sleepy: 0.2, cross: 0.22 });
  sides((k, ear) => s.bone(ear, () => s.at(k * 0.14, 0.53, 0.18, () => { s.ball(k * 0.02, -0.03, 0.01, [0.05, 0.062, 0.022], primary(0.75), { seg: 9 }); }, { rz: -k * 0.45 })));
  s.bone(between(Q.tip, Q.tail, -0.26, -0.21), () => s.tube([[0, 0.38, -0.2], [0.03, 0.45, -0.25], [0.02, 0.51, -0.2], [-0.03, 0.47, -0.17]], [0.032, 0.03, 0.026, 0.015], coat, { seg: 8, smooth: 8 }));
  s.bone(Q.tip, () => flame(s, [0, 0.47, -0.2], 0.13, 0.034, -0.35));
  legs(s, CINDERPUG_RIG, { top: 0.062, knee: 0.05, foot: 0.045, paw: 0.056, paint: coat, sock: coat, hoof: glowing(0.9) });
}

/** A boar that eats ore. */
export const SMELTUSK_RIG = fourLegs({ top: 0.33, side: 0.14, front: 0.22, back: -0.25, knee: 0.19, ankle: 0.05, neck: [0, 0.56, 0.24], head: [0, 0.54, 0.36], ear: [0.14, 0.76, 0.36], tail: [0, 0.62, -0.38], tip: [0, 0.6, -0.46], eyes: [0, 0.64, 0.54], jaw: [0, 0.42, 0.5] });
export function smeltusk(s: Sculpt) {
  s.bone(between(Q.body, Q.chest, -0.14, 0.12), () => {
    s.tube([[0, 0.52, -0.33], [0, 0.52, -0.1], [0, 0.56, 0.12], [0, 0.56, 0.27]], [0.2, 0.25, 0.285, 0.24], coat, { seg: 16, smooth: 9, shade: [0.72, 1.04] });
    // Bristles like a row of pokers that somebody left in the fire.
    const n = s.mid ? 11 : 6;
    for (let i = 0; i < n; i++) { const t = i / (n - 1), z = 0.3 - t * 0.6, y = 0.8 - t * t * 0.1; for (const x of s.mid ? [-0.05, 0.05] : [0]) spike(s, [x, y - 0.06, z], [x * 1.8, y + 0.13 - t * 0.05, z - 0.09], 0.032, i % 2 ? glowing() : { c: 0xffd45e, glow: Glow.always }, 5); }
    if (s.mid) s.both(() => { for (const [z, y] of [[-0.18, 0.56], [0.0, 0.6], [0.17, 0.62]]) s.at(0.225 + (z + 0.18) * 0.12, y, z, () => { s.slab(0, 0, 0, [[-0.075, -0.12], [0.075, -0.12], [0.08, 0.09], [0.05, 0.12], [-0.05, 0.12], [-0.08, 0.09]], 0.03, metal(0x6d6f7a, 0.6), { bevel: 0.01 }); s.ball(0, -0.07, 0.02, 0.014, metal(0xb9a06a, 0.7), { seg: 6 }); }, { ry: Math.PI / 2, rx: -0.25 }); });
  });
  s.bone(Q.head, () => {
    s.ball(0, 0.6, 0.4, [0.225, 0.215, 0.23], coat, { seg: 17, pow: 2.2, shade: [0.8, 1.04] });
    s.at(0, 0.53, 0.56, () => s.tube([[0, 0, -0.05], [0, -0.015, 0.1], [0, -0.02, 0.2]], [0.15, 0.115, 0.108], coat, { seg: 13, caps: 'flat' }), { rx: 0.05 });
    s.at(0, 0.5, 0.76, () => { s.cyl(0, -0.02, 0, 0.12, 0.112, 0.055, mark, { seg: 14, bevel: 0.014 }); s.both(() => s.ball(0.042, 0.036, 0, [0.022, 0.009, 0.034], INK, { seg: 7 })); }, { rx: Math.PI / 2 - 0.05 });
    // Far too much tusk, still glowing.
    s.both(() => { s.tube([[0.12, 0.45, 0.62], [0.24, 0.46, 0.72], [0.29, 0.6, 0.79], [0.25, 0.77, 0.79]], [0.045, 0.05, 0.038, 0.004], glowing(), { seg: 9, smooth: 9 }); if (s.mid) s.ball(0.13, 0.45, 0.63, [0.058, 0.05, 0.055], metal(0x6d6f7a, 0.6), { seg: 8 }); });
    s.both(() => s.at(0.115, 0.735, 0.59, () => s.ball(0, 0, 0, [0.08, 0.028, 0.045], primary(0.62), { seg: 8 }), { rz: 0.35 }));
  });
  s.bone(Q.jaw, () => s.ball(0, 0.425, 0.6, [0.09, 0.04, 0.12], primary(0.85), { seg: 10 }));
  stare(s, FACE, [0.118, 0.665, 0.6], 0.05, 0.5, { iris: 0xffb02e, lid: primary(0.7), sleepy: 0.24, cross: 0.35 });
  sides((k, ear) => s.bone(ear, () => s.at(k * 0.17, 0.76, 0.36, () => s.cyl(0, 0, 0, 0.065, 0.008, 0.14, primary(0.85), { seg: 8, flat: 0.4, bevel: 0.006 }), { rz: -k * 0.8, rx: 0.2 })));
  s.bone(between(Q.tip, Q.tail, -0.46, -0.38), () => s.tube([[0, 0.6, -0.36], [0.02, 0.63, -0.43], [0, 0.55, -0.49]], [0.02, 0.016, 0.012], coat, { seg: 6, smooth: 5 }));
  s.bone(Q.tip, () => s.ball(0, 0.53, -0.495, [0.03, 0.05, 0.03], glowing(), { seg: 7 }));
  legs(s, SMELTUSK_RIG, { top: 0.105, knee: 0.07, foot: 0.055, paw: 0.066, paint: coat, sock: primary(0.7), hoof: 0x2f2a30 });
}

/** A dragon, technically. */
export const TOASTWYRM_RIG = fourLegs({ top: 0.34, side: 0.18, front: 0.19, back: -0.22, knee: 0.2, ankle: 0.05, neck: [0, 0.66, 0.2], head: [0, 0.88, 0.28], ear: [0.17, 1.12, 0.24], tail: [0, 0.42, -0.38], tip: [0, 0.34, -0.72], eyes: [0, 1.05, 0.46], jaw: [0, 0.86, 0.42] });
export function toastwyrm(s: Sculpt) {
  s.bone(between(Q.body, Q.chest, -0.12, 0.1), () => {
    s.ball(0, 0.47, -0.05, [0.3, 0.3, 0.32], coat, { seg: 18, shade: [0.76, 1.05] });
    s.ball(0, 0.6, 0.1, [0.225, 0.22, 0.2], coat, { seg: 14 });
    // The belly, plate by plate. It has eaten well.
    s.ball(0, 0.45, 0.08, [0.235, 0.25, 0.235], mark, { seg: 15 });
    if (s.mid) for (const y of [0.3, 0.39, 0.48, 0.57, 0.65]) { const w = Math.sqrt(Math.max(0, 1 - ((y - 0.45) / 0.25) ** 2)); s.tube(Array.from({ length: 7 }, (_, i): V3 => { const a = (i / 6 - 0.5) * 2.1; return [Math.sin(a) * 0.238 * w, y, 0.08 + Math.cos(a) * 0.238 * w]; }), 0.008, secondary(0.78), { seg: 4 }); }
  });
  s.bone(neckBend(0.7, 0.86), () => s.tube([[0, 0.62, 0.14], [0, 0.78, 0.23], [0, 0.95, 0.27]], [0.19, 0.145, 0.13], coat, { seg: 13, smooth: 6 }));
  // Back plates, from the neck to the tail.
  const blade = (y: number, z: number, h: number, back: number) => s.tube([[0, y - 0.03, z], [0, y + h, z - back]], [h * 0.42, 0.006], magic, { seg: 6, flat: 0.45, caps: 'flat' });
  s.bone(Q.neck, () => { blade(0.86, 0.12, 0.13, 0.08); });
  s.bone(Q.body, () => { blade(0.78, -0.04, 0.16, 0.1); blade(0.72, -0.17, 0.16, 0.11); blade(0.62, -0.28, 0.14, 0.1); });
  // Wings that nobody believes in.
  s.bone(Q.chest, () => s.both(() => {
    const root: V3 = [0.17, 0.74, -0.02], elbow: V3 = [0.36, 0.98, -0.12], tips: V3[] = [[0.62, 1.04, -0.2], [0.6, 0.84, -0.27], [0.47, 0.68, -0.26], [0.25, 0.62, -0.2]];
    s.tube([root, elbow, tips[0]], [0.032, 0.026, 0.008], coat, { seg: 7 });
    if (s.mid) for (const t of tips.slice(1, 3)) s.tube([elbow, t], [0.018, 0.006], coat, { seg: 5 });
    tips.slice(1).forEach((t, i) => s.cloth(3, 3, (u, v) => { const a = tips[i], sag = Math.sin(v * Math.PI) * u * 0.05; return [0, 1, 2].map((k) => elbow[k] + ((a[k] + (t[k] - a[k]) * v) - elbow[k]) * (0.06 + u * 0.94 - sag * 1.6)) as unknown as V3; }, magic));
  }));
  s.bone(Q.head, () => {
    s.ball(0, 1.02, 0.29, [0.215, 0.19, 0.2], coat, { seg: 18, pow: 2.15 });
    s.ball(0, 0.955, 0.44, [0.165, 0.105, 0.145], coat, { seg: 15, pow: 2.3 });
    s.both(() => { s.ball(0.06, 1.025, 0.555, [0.036, 0.03, 0.026], primary(1.08), { seg: 8 }); s.ball(0.062, 1.032, 0.58, [0.015, 0.012, 0.01], glowing(), { seg: 6 }); });
    // Horns like croissants.
    s.both(() => { s.tube([[0.12, 1.16, 0.22], [0.2, 1.28, 0.14], [0.3, 1.34, 0.1], [0.34, 1.42, 0.14]], [0.055, 0.05, 0.034, 0.005], mark, { seg: 8, smooth: 8 }); if (s.mid) for (const [x, y, z] of [[0.17, 1.235, 0.17], [0.235, 1.305, 0.12]] as V3[]) s.at(x, y, z, () => s.lathe(0, 0, 0, [[0.044, -0.012], [0.054, 0], [0.044, 0.012]], secondary(0.75), { seg: 9 }), { rz: -0.8 }); });
    if (s.mid) blade(1.18, 0.24, 0.12, 0.07);
  });
  s.bone(Q.jaw, () => { s.ball(0, 0.865, 0.42, [0.14, 0.05, 0.145], mark, { seg: 13 }); s.both(() => { spike(s, [0.09, 0.885, 0.52], [0.093, 0.955, 0.548], 0.02, TOOTH, 5); }); if (s.mid) s.ball(0, 0.895, 0.43, [0.09, 0.02, 0.1], glowing(), { seg: 8 }); });
  stare(s, FACE, [0.118, 1.085, 0.435], 0.066, 0.4, { iris: 0xf2b22e, slit: true, lid: primary(0.86), sleepy: 0.18, cross: 0.2 });
  sides((k, ear) => s.bone(ear, () => s.at(k * 0.21, 1.08, 0.25, () => { s.cloth(4, 2, (u, v) => [k * u * 0.15, (v - 0.4) * 0.15 * (1 - u * 0.75) + u * 0.05, -u * 0.05], magic); }, {})));
  s.bone(between(Q.tip, Q.tail, -0.66, -0.42), () => s.tube([[0, 0.42, -0.28], [0, 0.34, -0.48], [0, 0.31, -0.68], [0, 0.42, -0.84]], [0.18, 0.12, 0.075, 0.045], coat, { seg: 12, smooth: 9 }));
  s.bone(Q.tail, () => { blade(0.46, -0.44, 0.11, 0.08); if (s.mid) blade(0.4, -0.57, 0.09, 0.07); });
  s.bone(Q.tip, () => flame(s, [0, 0.42, -0.85], 0.28, 0.08, -0.3));
  legs(s, TOASTWYRM_RIG, { top: 0.13, knee: 0.092, foot: 0.075, paw: 0.1, paint: coat, sock: primary(0.88) });
}

// ---- Gloop Fen -------------------------------------------------------------------------------

/** All mouth, with a lily pad on top. */
export const CROAKLE_RIG = fourLegs({ top: 0.17, side: 0.15, front: 0.11, back: -0.1, knee: 0.1, ankle: 0.025, neck: [0, 0.22, 0.05], head: [0, 0.27, 0.07], ear: [0.09, 0.52, 0.04], tail: [0, 0.2, -0.2], tip: [0, 0.2, -0.22], eyes: [0, 0.47, 0.14], jaw: [0, 0.21, 0.08] });
export function croakle(s: Sculpt) {
  s.bone(between(Q.body, Q.chest, -0.08, 0.06), () => {
    s.ball(0, 0.215, -0.05, [0.215, 0.17, 0.2], coat, { seg: 17, shade: [0.76, 1.03] });
    if (s.mid) for (const [x, y, z, r] of [[0.12, 0.33, -0.11, 0.032], [-0.1, 0.35, -0.08, 0.04], [0.02, 0.35, -0.16, 0.034], [-0.17, 0.27, -0.12, 0.028]]) s.ball(x, y, z, [r, r * 0.55, r], primary(0.74), { seg: 8 });
  });
  s.bone(Q.head, () => {
    s.ball(0, 0.325, 0.075, [0.245, 0.115, 0.185], coat, { seg: 19, from: 0, to: 0.62, shade: [0.88, 1.05] });
    s.both(() => { s.ball(0.115, 0.455, 0.1, [0.08, 0.075, 0.075], coat, { seg: 12 }); if (s.mid) s.ball(0.03, 0.375, 0.246, [0.009, 0.007, 0.006], INK, { seg: 5 }); });
    // The hat.
    s.at(-0.015, 0.515, -0.005, () => {
      s.cloth(20, 2, (u, v) => { const a = 0.3 + u * (Math.PI * 2 - 0.6), d = v * 0.2; return [Math.sin(a + Math.PI) * d, 0.012 + Math.sin(a * 3) * 0.012 * v + v * v * 0.02, Math.cos(a + Math.PI) * d]; }, magic, { back: accent(0.7) });
      s.at(0.03, 0.02, -0.03, () => { for (const [n, r, l, t] of [[7, 0.02, 0.085, 0.95], [5, 0.012, 0.07, 0.45]] as const) if (s.mid || n === 5) ring(n, (a) => s.at(0, 0.005, 0, () => s.at(0, 0, r, () => s.ball(0, l * 0.5, 0, [0.026, l * 0.55, 0.011], mark, { seg: 7 }), { rx: t }), { ry: a + n })); s.ball(0, 0.035, 0, 0.022, C.gold, { seg: 7 }); });
    }, { rz: 0.16, rx: -0.05 });
  });
  s.bone(Q.jaw, () => {
    // From ear to ear, if it had ears.
    s.ball(0, 0.28, 0.075, [0.24, 0.115, 0.18], 0xf3ecb4, { seg: 19, from: 0.44, to: 1 });
    s.ball(0, 0.2, 0.15, [0.16, 0.1, 0.1], 0xf3ecb4, { seg: 13 });
    if (s.mid) s.tube(Array.from({ length: 11 }, (_, i): V3 => { const a = (i / 10 - 0.5) * 2.9; return [Math.sin(a) * 0.243, 0.293 + Math.abs(a) ** 2 * 0.012, 0.075 + Math.cos(a) * 0.183]; }), 0.007, darker(GUMS, 0.35), { seg: 5 });
  });
  stare(s, FACE, [0.12, 0.468, 0.142], 0.062, 0.3, { iris: 0xe8b93a, lid: primary(0.9), sleepy: 0.2 });
  legs(s, CROAKLE_RIG, { top: 0.065, knee: 0.042, foot: 0.032, paw: 0.05, paint: coat, sock: coat });
  // Big folded thighs, and toes with pads.
  CROAKLE_RIG.legs.forEach(({ bone }, i) => {
    const [x, , z] = CROAKLE_RIG.joints[bone].at;
    if (i > 1) s.bone(bone, () => s.at(x + Math.sign(x) * 0.055, 0.135, z - 0.01, () => s.ball(0, 0, 0, [0.07, 0.075, 0.135], primary(0.93), { seg: 11 }), { rx: -0.4 }));
    if (s.mid) s.bone(bone + 2, () => { for (const a of [-0.7, 0, 0.7]) { const p: V3 = [x + Math.sin(a) * 0.1, 0.014, z + 0.03 + Math.cos(a) * 0.1]; s.tube([[x, 0.03, z], p], [0.02, 0.012], coat, { seg: 5 }); s.ball(...p, [0.02, 0.013, 0.02], magic, { seg: 6 }); } });
  });
}

/** Was in a bad mood before you got here, too. */
export const MUDGEON_RIG = fourLegs({ top: 0.26, side: 0.17, front: 0.2, back: -0.25, knee: 0.15, ankle: 0.045, neck: [0, 0.48, 0.22], head: [0, 0.5, 0.32], ear: [0.15, 0.77, 0.26], tail: [0, 0.48, -0.42], tip: [0, 0.42, -0.46], eyes: [0, 0.7, 0.42], jaw: [0, 0.42, 0.38] });
export function mudgeon(s: Sculpt) {
  s.bone(between(Q.body, Q.chest, -0.14, 0.12), () => {
    s.ball(0, 0.45, -0.08, [0.305, 0.275, 0.38], coat, { seg: 18, pow: 2.25, shade: [0.72, 1.04] });
    // A coat of mud, still running.
    s.ball(0, 0.47, -0.08, [0.318, 0.285, 0.39], mark, { seg: 18, pow: 2.25, from: 0, to: 0.36 });
    if (s.mid) ring(12, (a, i) => { const x = Math.sin(a) * 0.288, z = -0.08 + Math.cos(a) * 0.355, l = 0.07 + ((i * 5) % 4) * 0.035; s.tube([[x * 0.97, 0.6, z * 0.98], [x * 1.055, 0.54, z * 1.04], [x * 1.05, 0.54 - l, z * 1.03]], [0.04, 0.038, 0.026], mark, { seg: 7 }); });
  });
  s.bone(Q.head, () => {
    s.ball(0, 0.62, 0.32, [0.215, 0.185, 0.2], coat, { seg: 17, pow: 2.2 });
    // More mouth than anything needs.
    s.ball(0, 0.545, 0.55, [0.265, 0.155, 0.2], coat, { seg: 19, pow: 2.5, shade: [0.86, 1.04] });
    s.both(() => { s.ball(0.12, 0.69, 0.655, [0.052, 0.036, 0.04], primary(1.06), { seg: 9 }); s.ball(0.122, 0.704, 0.682, [0.022, 0.013, 0.013], INK, { seg: 6 }); });
    s.both(() => s.at(0.105, 0.785, 0.42, () => s.ball(0, 0, 0, [0.085, 0.034, 0.05], primary(0.72), { seg: 9 }), { rz: 0.35 }));
    s.ball(0, 0.79, 0.29, [0.16, 0.045, 0.14], mark, { seg: 11 });
    // A reed that nobody dares to mention.
    if (s.mid) { s.tube([[-0.06, 0.8, 0.3], [-0.1, 0.92, 0.29], [-0.17, 1.0, 0.31]], [0.008, 0.007, 0.004], 0x7da24a, { seg: 5, smooth: 4 }); s.at(0.05, 0.82, 0.29, () => s.ball(0, 0.0, 0, [0.055, 0.012, 0.05], magic, { seg: 9 }), { rz: 0.2 }); }
  });
  s.bone(Q.jaw, () => {
    s.ball(0, 0.4, 0.53, [0.235, 0.08, 0.19], primary(0.9), { seg: 17, pow: 2.4 });
    s.both(() => s.cyl(0.13, 0.425, 0.66, 0.03, 0.024, 0.095, TOOTH, { seg: 9, bevel: 0.01 }));
  });
  stare(s, FACE, [0.1, 0.725, 0.445], 0.05, 0.3, { iris: 0x9a6a2f, lid: primary(0.8), sleepy: 0.3, cross: 0.3 });
  sides((k, ear) => s.bone(ear, () => s.at(k * 0.18, 0.79, 0.25, () => { s.ball(0, 0, 0, [0.05, 0.055, 0.025], coat, { seg: 9 }); if (s.mid) s.ball(0, 0, 0.014, [0.03, 0.034, 0.018], 0xd49a92, { seg: 7 }); }, { rz: -k * 0.5 })));
  s.bone(between(Q.tip, Q.tail, -0.46, -0.42), () => s.tube([[0, 0.5, -0.43], [0, 0.42, -0.49]], [0.03, 0.022], coat, { seg: 7 }));
  legs(s, MUDGEON_RIG, { top: 0.115, knee: 0.1, foot: 0.092, paw: 0.105, paint: coat, sock: mark, hoof: mark });
}

/** If you can see the lantern, it can see you. */
export const MURKMAW_RIG = fourLegs({ top: 0.24, side: 0.21, front: 0.18, back: -0.26, knee: 0.14, ankle: 0.035, neck: [0, 0.32, 0.24], head: [0, 0.33, 0.32], ear: [0.05, 0.52, 0.32], tail: [0, 0.3, -0.4], tip: [0, 0.22, -0.74], eyes: [0, 0.5, 0.42], jaw: [0, 0.27, 0.32] });
export function murkmaw(s: Sculpt) {
  s.bone(between(Q.body, Q.chest, -0.14, 0.1), () => {
    s.tube([[0, 0.3, -0.42], [0, 0.31, -0.2], [0, 0.31, 0.05], [0, 0.32, 0.28]], [0.17, 0.225, 0.235, 0.19], coat, { seg: 16, smooth: 9, shade: [0.7, 1.05] });
    s.ball(0, 0.22, -0.05, [0.19, 0.12, 0.34], mark, { seg: 13 });
    const n = s.mid ? 6 : 3;
    for (let i = 0; i < n; i++) { const z = 0.2 - (i / (n - 1)) * 0.58; for (const x of [-0.09, 0.09]) spike(s, [x, 0.49, z], [x * 1.25, 0.63 - Math.abs(z + 0.05) * 0.1, z - 0.06], 0.045, primary(0.7), 5); }
    if (s.mid) for (const [x, z] of [[0.13, -0.05], [-0.14, 0.1], [-0.1, -0.26]]) s.blob(x, 0.5, z, [0.08, 0.035, 0.09], 0x6d9440, { seed: z * 90, detail: 1, lumps: 0.25 });
  });
  s.bone(Q.head, () => {
    s.ball(0, 0.4, 0.34, [0.2, 0.13, 0.18], coat, { seg: 16, pow: 2.2 });
    s.at(0, 0.385, 0.42, () => s.tube([[0, 0, 0], [0, -0.005, 0.2], [0, 0.0, 0.42], [0, 0.005, 0.5]], [0.165, 0.13, 0.125, 0.1], coat, { seg: 14, flat: 0.52, smooth: 7 }), { rx: 0.03 });
    s.both(() => { s.ball(0.05, 0.43, 0.9, [0.036, 0.028, 0.032], coat, { seg: 8 }); s.ball(0.105, 0.485, 0.37, [0.072, 0.07, 0.075], coat, { seg: 11 }); });
    // Teeth all the way round, none of them straight.
    const n = s.fine ? 8 : s.mid ? 5 : 3;
    s.both((k) => { for (let i = 0; i < n; i++) { const z = 0.52 + (i / (n - 1)) * 0.36; spike(s, [0.13 - (z - 0.5) * 0.09, 0.345, z], [0.14 - (z - 0.5) * 0.09, 0.345 - 0.065 - ((i * 3 + (k > 0 ? 1 : 0)) % 3) * 0.014, z + 0.008], 0.02, TOOTH, 5); } });
    // The lantern, on a stalk that comes out over the nose.
    s.tube([[0, 0.5, 0.3], [0, 0.76, 0.27], [0, 0.93, 0.42], [0, 0.88, 0.62], [0, 0.8, 0.68]], [0.034, 0.024, 0.018, 0.013, 0.01], primary(0.8), { seg: 7, smooth: 10 });
    s.ball(0, 0.735, 0.69, [0.072, 0.082, 0.072], pulsing(), { seg: 13 });
    s.lathe(0, 0.79, 0.69, [[0, 0.03], [0.03, 0.02], [0.05, -0.008], [0.04, -0.014]], primary(0.7), { seg: 9 });
  });
  s.bone(Q.jaw, () => {
    s.at(0, 0.285, 0.32, () => s.tube([[0, 0, 0], [0, -0.005, 0.3], [0, 0, 0.55]], [0.165, 0.125, 0.095], mark, { seg: 13, flat: 0.32, smooth: 6 }), { rx: 0.02 });
    const n = s.mid ? 5 : 2;
    s.both(() => { for (let i = 0; i < n; i++) { const z = 0.55 + (i / (n - 1)) * 0.29; spike(s, [0.125 - (z - 0.5) * 0.09, 0.295, z], [0.135 - (z - 0.5) * 0.09, 0.36 + (i % 2) * 0.02, z], 0.018, TOOTH, 5); } });
  });
  stare(s, FACE, [0.112, 0.505, 0.405], 0.052, 0.35, { iris: 0xc9e04a, slit: true, lid: primary(0.85), sleepy: 0.24, cross: 0.18 });
  s.bone(between(Q.tip, Q.tail, -0.72, -0.4), () => {
    s.tube([[0, 0.3, -0.36], [0, 0.26, -0.56], [0, 0.2, -0.76], [0, 0.19, -0.98]], [0.165, 0.115, 0.07, 0.015], coat, { seg: 12, smooth: 8 });
    const n = s.mid ? 5 : 3;
    for (let i = 0; i < n; i++) { const t = i / (n - 1), z = -0.45 - t * 0.4; spike(s, [0, 0.36 - t * 0.12, z], [0, 0.48 - t * 0.17, z - 0.05], 0.04 - t * 0.016, primary(0.7), 5); }
  });
  legs(s, MURKMAW_RIG, { top: 0.085, knee: 0.062, foot: 0.052, paw: 0.075, paint: coat, sock: coat });
}

// ---- The Sizzle Sands ------------------------------------------------------------------------

/** Loves hugs. */
export const PRICKLET_RIG = fourLegs({ top: 0.15, side: 0.1, front: 0.07, back: -0.09, knee: 0.09, ankle: 0.03, neck: [0, 0.3, 0.02], head: [0, 0.34, 0.03], ear: [0.19, 0.4, 0.0], tail: [0, 0.22, -0.18], tip: [0, 0.23, -0.22], eyes: [0, 0.46, 0.19], jaw: [0, 0.34, 0.18] });
export function pricklet(s: Sculpt) {
  const ribs = 11;
  s.bone(neckBend(0.24, 0.44, Q.body, Q.head), () => {
    s.ball(0, 0.37, 0, [0.21, 0.275, 0.205], coat, { seg: ribs * 4, pow: 2.15, shade: [0.72, 1.06], bend: (x, y, z) => { const k = 1 + (s.mid ? 0.06 * Math.cos(Math.atan2(x, z) * ribs) : 0); return [x * k, y, z * k]; } });
    // Needles along every rib, but none on the face.
    if (s.mid) ring(ribs, (a) => { for (const v of s.fine ? [0.22, 0.36, 0.5, 0.64, 0.78] : [0.3, 0.55, 0.78]) { const d = Math.sin(v * Math.PI) ** 0.86, y = 0.37 + Math.cos(v * Math.PI) * 0.27, front = Math.cos(a) * d > 0.62 && y > 0.3; if (!front) spike(s, [Math.sin(a) * d * 0.215, y, Math.cos(a) * d * 0.21], [Math.sin(a) * d * 0.29, y + Math.cos(v * Math.PI) * 0.07, Math.cos(a) * d * 0.285], 0.007, 0xf6ecc6, 4); } });
  });
  s.bone(Q.head, () => {
    // A flower, slightly to one side.
    s.at(0.06, 0.635, 0.05, () => { ring(s.mid ? 7 : 5, (a) => s.at(0, 0, 0, () => s.at(0, 0, 0.018, () => s.ball(0, 0.05, 0, [0.034, 0.062, 0.012], magic, { seg: 8 }), { rx: 0.95 }), { ry: a })); s.ball(0, 0.018, 0, [0.03, 0.024, 0.03], C.gold, { seg: 8 }); }, { rx: 0.25, rz: -0.3 });
    s.both(() => s.ball(0.125, 0.395, 0.165, [0.032, 0.022, 0.014], 0xf29a9a, { seg: 8 }));
    s.ball(0, 0.425, 0.21, [0.018, 0.014, 0.012], primary(0.6), { seg: 7 });
  });
  stare(s, FACE, [0.072, 0.47, 0.178], 0.047, 0.36);
  mouth(s, Q.head, [0, 0.365, 0.213], 0.065, 0.04, 0.008);
  // Arms that it holds out to everybody.
  sides((k, ear) => s.bone(ear, () => { s.tube([[k * 0.17, 0.35, 0], [k * 0.28, 0.35, 0.02], [k * 0.33, 0.42, 0.03], [k * 0.33, 0.52, 0.03]], [0.052, 0.054, 0.054, 0.05], coat, { seg: 10, smooth: 8 }); if (s.mid) for (const [x, y, z] of [[0.05, 0, 0.03], [0.052, 0.07, -0.01], [0.0, 0.08, 0.05], [0.015, 0.0, -0.052]]) spike(s, [k * (0.33 + x * 0.9), 0.44 + y, 0.03 + z * 0.9], [k * (0.33 + x * 1.9), 0.46 + y, 0.03 + z * 1.9], 0.007, 0xf6ecc6, 4); }));
  legs(s, PRICKLET_RIG, { top: 0.065, knee: 0.058, foot: 0.055, paw: 0.062, paint: coat, sock: mark });
}

/** Asks riddles. */
export const SPHINXLET_RIG = fourLegs({ top: 0.34, side: 0.08, front: 0.17, back: -0.21, knee: 0.18, ankle: 0.035, neck: [0, 0.42, 0.18], head: [0, 0.56, 0.25], ear: [0.12, 0.83, 0.24], tail: [0, 0.4, -0.28], tip: [0, 0.42, -0.5], eyes: [0, 0.69, 0.42], jaw: [0, 0.59, 0.4] });
export function sphinxlet(s: Sculpt) {
  const gold = metal(0xf2bd3e, 0.7);
  s.bone(between(Q.body, Q.chest, -0.1, 0.08), () => {
    s.tube([[0, 0.355, -0.25], [0, 0.36, -0.1], [0, 0.355, 0.06], [0, 0.385, 0.18]], [0.115, 0.115, 0.115, 0.118], coat, { seg: 15, smooth: 9, shade: [0.8, 1.05] });
    // A collar out of a museum.
    s.at(0, 0.44, 0.185, () => [magic, gold, magic].forEach((p, i) => (s.mid || i === 1) && s.lathe(0, -i * 0.024, 0, [[0.09 + i * 0.024, 0.016], [0.112 + i * 0.026, 0], [0.09 + i * 0.024, -0.012]], p, { seg: 16, smooth: true })), { rx: 0.62 });
    // Little wings, folded.
    s.both(() => { for (let i = 0; i < (s.mid ? 4 : 2); i++) s.at(0.105 + i * 0.008, 0.45 - i * 0.03, 0.03 - i * 0.045, () => s.ball(0, 0, -0.08, [0.018, 0.034, 0.12 - i * 0.012], i % 2 ? magic : gold, { seg: 8 }), { rx: 0.42 - i * 0.08, ry: -0.12 }); });
  });
  s.bone(neckBend(0.45, 0.56), () => s.tube([[0, 0.4, 0.16], [0, 0.6, 0.27]], [0.1, 0.085], coat, { seg: 11 }));
  s.bone(Q.head, () => {
    s.ball(0, 0.69, 0.28, [0.165, 0.14, 0.145], coat, { seg: 18, pow: 2.25 });
    s.both(() => s.ball(0.032, 0.636, 0.415, [0.045, 0.034, 0.032], mark, { seg: 9 }));
    s.ball(0, 0.662, 0.442, [0.018, 0.012, 0.011], INK, { seg: 7 });
    // The headdress, striped, down to the shoulders on both sides.
    s.ball(0, 0.7, 0.255, [0.185, 0.16, 0.165], magic, { seg: 18, pow: 2.3, from: 0, to: 0.38 });
    s.at(0, 0.755, 0.27, () => s.lathe(0, 0, 0, [[0.165, -0.014], [0.186, 0], [0.165, 0.014]], gold, { seg: 18, smooth: true }), { rx: -0.22 });
    s.both(() => { const n = s.mid ? 7 : 3; for (let i = 0; i < n; i++) { const t = i / (n - 1); s.at(0.165 + t * 0.022, 0.74 - t * 0.25, 0.235 + t * 0.035, () => s.box(0, -0.13 / n, 0, 0.05 + t * 0.03, 0.262 / n + 0.004, 0.13 - t * 0.02, i % 2 ? gold : magic, { bevel: 0.008 }), { rz: 0.1 }); } });
    // And the cobra, who does most of the thinking.
    s.tube([[0, 0.8, 0.41], [0, 0.86, 0.45], [0, 0.915, 0.43], [0, 0.94, 0.455]], [0.02, 0.018, 0.02, 0.014], gold, { seg: 7, smooth: 6 });
    s.ball(0, 0.71, 0.428, [0.01, 0.045, 0.012], mark, { seg: 6 });
    if (s.mid) s.at(0, 0.6, 0.4, () => s.tube([[0, 0, 0], [0, -0.07, 0.015], [0, -0.115, 0.04]], [0.018, 0.02, 0.012], magic, { seg: 7 }));
  });
  stare(s, FACE, [0.072, 0.7, 0.39], 0.046, 0.35, { iris: 0x3fb7a6, slit: true, lid: primary(0.9), sleepy: 0.27 });
  if (s.mid) s.bone(Q.head, () => s.both(() => s.tube([[0.11, 0.692, 0.392], [0.15, 0.676, 0.36], [0.172, 0.682, 0.32]], [0.011, 0.009, 0.003], INK, { seg: 5 })));
  sides((k, ear) => s.bone(ear, () => s.at(k * 0.125, 0.815, 0.25, () => { s.cyl(0, 0, 0, 0.066, 0.008, 0.14, coat, { seg: 8, flat: 0.5, bevel: 0.006 }); if (s.mid) s.cyl(0, 0.008, 0.016, 0.044, 0.004, 0.1, 0xe2a3a0, { seg: 7, flat: 0.45, bevel: 0.004 }); }, { rz: -k * 0.42, ry: k * 0.2 })));
  s.bone(between(Q.tip, Q.tail, -0.52, -0.42), () => s.tube([[0, 0.4, -0.26], [0, 0.4, -0.38], [0, 0.42, -0.5], [0, 0.47, -0.62], [0, 0.56, -0.68]], [0.032, 0.028, 0.026, 0.024, 0.02], coat, { seg: 8, smooth: 8 }));
  s.bone(Q.tip, () => { s.ball(0, 0.59, -0.69, [0.045, 0.07, 0.045], magic, { seg: 9 }); s.at(0, 0.53, -0.665, () => s.lathe(0, 0, 0, [[0.024, -0.014], [0.036, 0], [0.024, 0.014]], gold, { seg: 9 }), { rx: -0.4 }); });
  legs(s, SPHINXLET_RIG, { top: 0.064, knee: 0.044, foot: 0.037, paw: 0.052, paint: coat, sock: coat, hoof: mark });
}

// ---- Humming Hollow --------------------------------------------------------------------------

/** A stone that hums. */
export const SHARDLE_RIG = fourLegs({ top: 0.17, side: 0.16, front: 0.14, back: -0.17, knee: 0.1, ankle: 0.035, neck: [0, 0.24, 0.2], head: [0, 0.27, 0.3], ear: [0.06, 0.4, 0.3], tail: [0, 0.18, -0.28], tip: [0, 0.16, -0.36], eyes: [0, 0.38, 0.4], jaw: [0, 0.25, 0.36] });
export function shardle(s: Sculpt) {
  s.bone(Q.body, () => {
    // Plain rock outside, cracked open at the top.
    s.lathe(0, 0.13, -0.03, [[0.2, 0], [0.285, 0.015], [0.3, 0.07], [0.275, 0.16], [0.2, 0.245], [0.17, 0.235], [0, 0.2]], coat, { seg: 11, shade: [0.72, 1.08] });
    s.ball(0, 0.16, -0.03, [0.23, 0.06, 0.24], mark, { seg: 14 });
    if (s.mid) ring(9, (a, i) => s.blob(Math.sin(a) * 0.255, 0.235 + (i % 3) * 0.03, -0.03 + Math.cos(a) * 0.255, [0.07, 0.06, 0.07], primary(0.86 + (i % 3) * 0.12), { seed: i, detail: 0, facet: true, lumps: 0.2 }));
    const gems: [number, number, number, number][] = [[0, 0, 0.36, 0.075], [0.11, 0.05, 0.25, 0.055], [-0.1, 0.07, 0.27, 0.058], [0.05, -0.12, 0.26, 0.055], [-0.1, -0.08, 0.23, 0.052], [0.02, 0.13, 0.2, 0.045], [0.15, -0.06, 0.17, 0.042], [-0.16, 0.0, 0.16, 0.04], [-0.02, -0.18, 0.17, 0.04]];
    gems.forEach(([x, z, h, r], i) => {
      if (!s.mid && i > 4) return;
      const top: V3 = [x * 1.75, 0.335 + h, -0.03 + z * 1.75], base: V3 = [x, 0.31, -0.03 + z], shoulder = base.map((b, k) => b + (top[k] - b) * 0.72) as unknown as V3;
      const paint = i % 3 === 1 ? { ...accent(1), glow: Glow.ice, shine: 0.7 } : pulsing();
      s.tube([base, shoulder], [r * 0.85, r], paint, { seg: 6, caps: 'none' });
      spike(s, shoulder, top, r, paint, 6);
    });
  });
  s.bone(between(Q.neck, Q.head, 0.2, 0.3), () => s.tube([[0, 0.22, 0.14], [0, 0.29, 0.3]], [0.085, 0.09], mark, { seg: 10 }));
  s.bone(Q.head, () => {
    s.ball(0, 0.34, 0.34, [0.135, 0.12, 0.125], mark, { seg: 16, pow: 2.2 });
    s.ball(0, 0.3, 0.435, [0.085, 0.06, 0.05], mark, { seg: 11 });
    s.both(() => s.ball(0.022, 0.325, 0.482, [0.008, 0.007, 0.005], INK, { seg: 5 }));
    s.blob(0, 0.425, 0.315, [0.125, 0.06, 0.115], primary(1), { seed: 5, detail: 1, facet: true, lumps: 0.16 });
    if (s.mid) s.both(() => s.ball(0.092, 0.305, 0.42, [0.024, 0.017, 0.014], 0xe59ac0, { seg: 7 }));
  });
  stare(s, FACE, [0.072, 0.378, 0.43], 0.046, 0.4, { iris: 0x7d5fd0, lid: secondary(0.85), sleepy: 0.16 });
  mouth(s, Q.head, [0, 0.27, 0.482], 0.04, 0.018, 0.006);
  s.bone(between(Q.tip, Q.tail, -0.36, -0.29), () => { s.tube([[0, 0.18, -0.26], [0, 0.15, -0.36], [0, 0.17, -0.42]], [0.05, 0.036, 0.015], mark, { seg: 8, smooth: 4 }); });
  s.bone(Q.tip, () => spike(s, [0, 0.16, -0.395], [0, 0.22, -0.49], 0.03, pulsing(), 6));
  legs(s, SHARDLE_RIG, { top: 0.075, knee: 0.064, foot: 0.062, paw: 0.07, paint: mark, sock: mark, hoof: primary(0.9) });
}

/** A goat with weather. */
export const BOLTBEARD_RIG = fourLegs({ top: 0.42, side: 0.105, front: 0.18, back: -0.22, knee: 0.24, ankle: 0.05, neck: [0, 0.54, 0.2], head: [0, 0.72, 0.31], ear: [0.1, 0.83, 0.3], tail: [0, 0.57, -0.31], tip: [0, 0.64, -0.36], eyes: [0, 0.82, 0.42], jaw: [0, 0.7, 0.42] });
export function boltbeard(s: Sculpt) {
  const cloud = (x: number, y: number, z: number, r: number, i: number, paint: Paint = primary(0.92 + (i % 3) * 0.05)) => s.blob(x, y, z, r, paint, { seed: i, detail: 1, lumps: 0.1 });
  s.bone(between(Q.body, Q.chest, -0.1, 0.1), () => {
    s.ball(0, 0.53, -0.02, [0.2, 0.19, 0.29], coat, { seg: 15, shade: [0.72, 1.03] });
    // Fair-weather clouds on top, trouble underneath.
    const n = s.mid ? 20 : 8;
    for (let i = 0; i < n; i++) { const h = 1 - (i / (n - 1)) * 1.55, d = Math.sqrt(Math.max(0, 1 - h * h)), a = i * 2.4; cloud(Math.sin(a) * d * 0.17, 0.53 + h * 0.155, -0.02 + Math.cos(a) * d * 0.245, 0.095, i, primary(h > 0 ? 1.04 : 0.78)); }
    if (s.mid) s.both(() => bolt(s, [0.2, 0.52, -0.03], 0.24, 0.42));
  });
  s.bone(neckBend(0.58, 0.72), () => s.tube([[0, 0.54, 0.17], [0, 0.65, 0.26], [0, 0.78, 0.31]], [0.12, 0.09, 0.08], mark, { seg: 11, smooth: 6 }));
  bigger(s, [0, 0.72, 0.31], 1.3, () => {
    s.bone(Q.head, () => {
      s.ball(0, 0.81, 0.34, [0.115, 0.11, 0.115], mark, { seg: 15 });
      s.at(0, 0.745, 0.44, () => s.ball(0, 0, 0, [0.074, 0.072, 0.125], mark, { seg: 13 }), { rx: 0.35 });
      s.both(() => s.ball(0.026, 0.735, 0.548, [0.013, 0.01, 0.008], INK, { seg: 6 }));
      for (const [x, y, z, r] of [[0, 0.925, 0.33, 0.065], [0.06, 0.905, 0.29, 0.055], [-0.055, 0.905, 0.3, 0.055]]) cloud(x, y, z, r, Math.round(x * 100) + 60, primary(1.05));
      // Horns straight out of a thunderstorm.
      s.both(() => s.at(0.07, 0.9, 0.31, () => zigzag(s, 0.34), { rz: -0.62, rx: -0.3 }));
    });
    s.bone(Q.jaw, () => {
      s.ball(0, 0.68, 0.46, [0.05, 0.03, 0.075], mark, { seg: 9 });
      for (const [x, y, z, r] of s.mid ? [[0, 0.63, 0.45, 0.085], [0.055, 0.6, 0.43, 0.065], [-0.055, 0.6, 0.43, 0.065], [0.02, 0.53, 0.44, 0.07], [-0.03, 0.5, 0.42, 0.055], [0, 0.44, 0.43, 0.045]] : [[0, 0.6, 0.44, 0.09], [0, 0.5, 0.43, 0.065]]) cloud(x, y, z, r, Math.round((x + y) * 100), primary(1.05));
      s.at(0.01, 0.52, 0.505, () => bolt(s, [0, 0, 0], 0.13, 0), { ry: -Math.PI / 2 });
    });
    stare(s, FACE, [0.08, 0.828, 0.415], 0.044, 0.6, { iris: 0xf2c93e, lid: secondary(0.82), sleepy: 0.22, cross: 0.25 });
    sides((k, ear) => s.bone(ear, () => s.at(k * 0.16, 0.83, 0.3, () => s.ball(0, 0, 0, [0.075, 0.024, 0.04], mark, { seg: 9 }), { rz: k * 0.2 })));
  });
  s.bone(Q.tail, () => { cloud(0, 0.6, -0.33, 0.07, 80); if (s.mid) cloud(0.02, 0.66, -0.36, 0.05, 81); });
  legs(s, BOLTBEARD_RIG, { top: 0.065, knee: 0.04, foot: 0.032, paw: 0.044, paint: mark, sock: mark, hoof: glowing() });
}
/** A bolt of lightning, `h` high, hanging down from here and facing sideways. */
function bolt(s: Sculpt, [x, y, z]: V3, h: number, rx: number) {
  s.at(x, y, z, () => s.slab(0, 0, 0, [[-0.1, 0.5], [0.16, 0.5], [0.05, 0.12], [0.2, 0.12], [-0.12, -0.5], [-0.02, -0.04], [-0.2, -0.04]].map(([a, b]) => [a * h, b * h] as const), 0.03, glowing(), { bevel: 0.006 }), { ry: Math.PI / 2, rx });
}
/** The same, as a horn that grows up from here. */
function zigzag(s: Sculpt, h: number) {
  s.slab(0, 0, 0, [[-0.13, 0], [0.13, 0], [0.3, 0.42], [0.1, 0.4], [0.2, 1], [-0.17, 0.52], [0.05, 0.54]].map(([a, b]) => [a * h, b * h] as const), 0.05, glowing(), { bevel: 0.012 });
}
