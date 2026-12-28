import { C, darker, lighter, metal, mix, pulse } from '../kit/paint';
import { rng } from '../kit/rng';
import type { Sculpt, V3 } from '../kit/sculpt';
import { J } from './rig';

const HIDE = 0x54707a, HIDE_DARK = 0x3d5460, BELLY = 0xb9ae8c, BONE = 0xe9dfc6, HORN = 0x6b4a44, SHELL = 0x5a5f69;
const EMBER = pulse(0xff6a32);

const ease = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
type Weights = readonly [number, number, number];
const trunk = (_x: number, _y: number, z: number): Weights => (z > 2.6 ? [J.chest, J.neck, ease(3.4, 6, z)] : [J.hips, J.chest, ease(-4.6, 0.4, z)]);
const arm = (x: number, y: number): Weights => {
  const [a, f, h] = x > 0 ? [J.armL, J.foreL, J.handL] : [J.armR, J.foreR, J.handR];
  return y > 8.4 ? [a, J.chest, ease(9.6, 12.4, y) * 0.55] : y > 3.2 ? [f, a, ease(4.9, 6.6, y)] : [h, f, ease(1.3, 2.4, y)];
};
const leg = (x: number, y: number): Weights => {
  const [t, s, f] = x > 0 ? [J.thighL, J.shinL, J.footL] : [J.thighR, J.shinR, J.footR];
  return y > 5.4 ? [t, J.hips, ease(6.6, 8.6, y) * 0.6] : y > 2.2 ? [s, t, ease(3, 4.5, y)] : [f, s, ease(0.8, 1.8, y)];
};
const tail = (_x: number, _y: number, z: number): Weights => (z > -9.6 ? [J.tail1, J.hips, ease(-9.4, -7, z)] : z > -13 ? [J.tail2, J.tail1, ease(-12.4, -10.4, z)] : [J.tail3, J.tail2, ease(-15.8, -13.6, z)]);

/** A colossus that has been asleep under the sea for so long that an island grew on its back. */
export function beast(s: Sculpt) {
  const r = rng(17);
  s.bone(trunk, () => {
    s.tube([[0, 7, -8.4], [0, 7.4, -6], [0, 8.1, -2.8], [0, 9, 0.6], [0, 9.6, 3.2], [0, 10, 5.4]], [1.9, 3.1, 3.9, 4.5, 4.1, 2.8], HIDE, { seg: 22, smooth: 18, shade: [0.72, 1.06] });
    s.tube([[0, 5.6, -6], [0, 5.3, -2.8], [0, 5.9, 0.6], [0, 7.2, 3.4]], [1.8, 2.5, 2.9, 2.3], BELLY, { seg: 16, smooth: 10, shade: [0.8, 1.05] });
  });
  island(s, r);
  for (const k of [1, -1]) {
    s.bone(arm, () => {
      s.tube([[k * 3.4, 10.6, 2.6], [k * 4.6, 9.4, 2.4], [k * 5.35, 7, 2], [k * 5.35, 5.2, 1.95], [k * 5.25, 3.4, 2.7], [k * 5, 1.7, 3.4]], [2.5, 2.55, 1.95, 1.75, 2.15, 1.65], HIDE, { seg: 17, smooth: 20, shade: [0.74, 1.05] });
      // Stone plates down the arm, with fire showing between them.
      const plates = s.mid ? 6 : 3;
      for (let i = 0; i < plates; i++) { const y = 10.9 - i * (s.mid ? 1.35 : 2.6), x = 5.7 + Math.min(1.5, i * 0.55) - Math.max(0, i - 3) * 0.12; s.at(k * x, y, 2.1 + (i > 3 ? 0.35 : 0), () => { s.blob(0, 0, 0, [0.75, 0.95, 1.5 - i * 0.07], i % 2 ? SHELL : darker(SHELL, 0.12), { facet: true, seed: i + (k > 0 ? 0 : 9), lumps: 0.13, detail: 2 }); if (s.mid) s.ball(-k * 0.2, -0.68, 0, [0.6, 0.12, 1.2], EMBER, { seg: 12 }); }, { rz: k * (-0.55 + i * 0.12) }); }
      // Fist.
      s.ball(k * 5, 1.35, 3.8, [1.75, 1.35, 1.75], HIDE, { seg: 18, pow: 2.5, shade: [0.66, 1.02] });
      for (let i = 0; i < 4; i++) { const x = k * (3.75 + i * 0.84); s.ball(x, 1.0, 5.05 - Math.abs(i - 1.5) * 0.16, [0.52, 0.92, 0.85], HIDE_DARK, { seg: 11 }); if (s.mid) s.at(x, 0.42, 5.6 - Math.abs(i - 1.5) * 0.16, () => s.cyl(0, 0, 0, 0.32, 0.02, 1.05, BONE, { seg: 8 }), { rx: 1.75 }); }
      s.ball(k * 3.35, 1.25, 3.9, [0.6, 0.62, 1.1], HIDE_DARK, { seg: 10 });
    });
    s.bone(leg, () => {
      s.tube([[k * 2, 7.4, -5.2], [k * 2.9, 6, -5], [k * 3.2, 3.9, -4], [k * 3.1, 2.4, -4.8], [k * 3, 1.1, -5.2]], [2.3, 2.35, 1.6, 1.25, 1.2], HIDE, { seg: 15, smooth: 14, shade: [0.72, 1.02] });
      s.ball(k * 3, 0.72, -4.5, [1.5, 0.76, 2.05], HIDE_DARK, { seg: 14, pow: 2.5 });
      for (let i = 0; i < 3; i++) s.at(k * 3 + (i - 1) * 0.85, 0.4, -2.75, () => s.cyl(0, 0, 0, 0.32, 0.03, 0.95, BONE, { seg: 8 }), { rx: 1.62 });
      if (s.mid) s.blob(k * 3.4, 4.2, -2.75, [0.95, 0.85, 0.5], SHELL, { facet: true, seed: 5, lumps: 0.12 });
    });
  }
  // Tail with a rocky club at the end.
  s.bone(tail, () => {
    s.tube([[0, 7.1, -7.2], [0, 6.6, -9.8], [0, 5.7, -12.4], [0, 4.9, -15], [0, 4.6, -17.2]], [2.2, 1.7, 1.25, 0.95, 0.85], HIDE, { seg: 13, smooth: 16, shade: [0.75, 1.04] });
    for (let i = 0; i < (s.mid ? 6 : 3); i++) { const t = i / (s.mid ? 5 : 2); s.at(0, 8.7 - t * 3, -9 - t * 7, () => s.blob(0, 0, 0, [0.45, 0.95 - t * 0.3, 0.7], SHELL, { facet: true, seed: i, detail: 1 }), { rx: -0.5 }); }
    s.blob(0, 4.7, -17.8, [1.75, 1.5, 1.7], SHELL, { facet: true, seed: 6, lumps: 0.16 });
    if (s.mid) for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.28; s.at(Math.sin(a) * 1.35, 4.7 + Math.cos(a) * 1.2, -18, () => s.cyl(0, 0, 0, 0.42, 0.03, 1.3, BONE, { seg: 7 }), { rz: -a }); }
  });
  skull(s);
}

/** Head: hide underneath, a mask of bone on top, horns, teeth and burning eyes. */
function skull(s: Sculpt) {
  s.bone(J.head, () => {
    s.ball(0, 10.8, 7, [2.55, 2.2, 2.4], HIDE, { seg: 18, pow: 2.4, shade: [0.76, 1.04] });
    // Bone mask.
    s.ball(0, 11.35, 7.1, [2.72, 1.95, 2.45], BONE, { seg: 20, pow: 2.3, to: 0.56, shade: [0.8, 1.04] });
    s.ball(0, 10.6, 9.4, [1.75, 1.05, 2.1], BONE, { seg: 16, pow: 2.6, shade: [0.74, 1.03] });
    s.ball(0, 11.05, 11.05, [1.05, 0.62, 0.8], lighter(BONE, 0.2), { seg: 12 });
    s.both(() => {
      s.ball(1.45, 11.75, 8.75, [0.78, 0.62, 0.55], 0x2b2028, { seg: 13 });
      s.ball(1.52, 11.72, 9.08, [0.42, 0.36, 0.3], pulse(0xff4a26), { seg: 11 });
      s.at(1.5, 12.35, 8.9, () => s.ball(0, 0, 0, [1.05, 0.36, 0.62], BONE, { seg: 11 }), { rz: 0.42 });
      s.ball(0.42, 11.2, 11.72, [0.2, 0.26, 0.16], 0x2b2028, { seg: 8 });
      // Teeth along the upper jaw.
      const n = s.fine ? 7 : 4;
      for (let i = 0; i < n; i++) { const t = i / (n - 1), z = 11.05 - t * 3.1, x = 1.62 * Math.sqrt(Math.max(0.06, 1 - ((z - 9.4) / 2.1) ** 2 * 0.95)) * 0.93; s.at(x, 9.98, z, () => s.cyl(0, 0, 0, 0.22, 0.02, i === 1 ? 1.35 : 0.72 + (i % 2) * 0.2, C.white, { seg: 8 }), { rx: Math.PI, rz: 0.12 }); }
      s.tube([[1.7, 12.5, 6.5], [3.5, 13.2, 5.8], [4.9, 12.7, 6.8], [5.4, 13.1, 8.5], [4.9, 14.3, 9.5]], [0.95, 0.85, 0.66, 0.4, 0.06], HORN, { seg: 12, smooth: 16, shade: [0.8, 1.12] });
      if (s.mid) for (let i = 0; i < 4; i++) { const t = 0.12 + i * 0.13, p = [1.7 + t * 5.6, 12.6 + Math.sin(t * 5) * 0.55, 6.5 - Math.sin(t * 5) * 0.65] as const; s.ball(p[0], p[1], p[2], [0.2, 0.95 - i * 0.04, 0.95 - i * 0.04], darker(HORN, 0.25), { seg: 12 }); }
      if (s.mid) s.tube([[2.3, 10.4, 6.6], [3.1, 10.2, 5.8], [3.5, 9.7, 5.1]], [0.5, 0.36, 0.05], BONE, { seg: 8, smooth: 6 });
    });
    if (s.mid) for (let i = 0; i < 4; i++) s.at(0, 13.15 - i * 0.12 - (i > 1 ? 0.25 : 0), 8.3 - i * 1.15, () => s.cyl(0, 0, 0, 0.4, 0.02, 1.15 - Math.abs(i - 1.3) * 0.16, BONE, { seg: 8 }), { rx: -0.25 - i * 0.12 });
    s.ball(0, 9.9, 8.4, [1.35, 0.35, 1.9], 0x7a2f3a, { seg: 12 });
  });
  s.bone(J.jaw, () => {
    s.ball(0, 9.15, 8.5, [1.65, 0.72, 2.35], HIDE, { seg: 16, pow: 2.5, shade: [0.7, 1.05] });
    s.ball(0, 9.45, 8.6, [1.35, 0.5, 2.05], 0x8e3442, { seg: 13, pow: 2.4 });
    s.ball(0, 9.7, 8.9, [0.72, 0.28, 1.5], 0xd86f78, { seg: 11 });
    s.ball(0, 9.62, 7.4, [0.8, 0.5, 0.6], EMBER, { seg: 10 });
    s.both(() => { const n = s.fine ? 6 : 3; for (let i = 0; i < n; i++) { const t = i / (n - 1), z = 10.65 - t * 2.9, x = 1.5 * Math.sqrt(Math.max(0.08, 1 - ((z - 8.5) / 2.35) ** 2 * 0.98)); s.at(x, 9.4, z, () => s.cyl(0, 0, 0, 0.2, 0.02, 0.7 + (i === 1 ? 0.5 : 0), C.white, { seg: 8 }), { rz: -0.12 }); } });
    // Weed for a beard.
    if (s.mid) for (let i = 0; i < 9; i++) { const x = -1.2 + i * 0.3; s.tube([[x, 8.75, 9.4 - Math.abs(x)], [x * 1.05, 7.9 - (i % 3) * 0.3, 9.3 - Math.abs(x)], [x * 1.1 + 0.1, 7.2 - (i % 3) * 0.5, 9.0 - Math.abs(x)]], [0.17, 0.14, 0.02], i % 2 ? C.leafDark : 0x4a7a4a, { seg: 6, smooth: 6 }); }
  });
}

/** The island: rock, grass, pines, a wrecked boat and the top of an old lighthouse. */
function island(s: Sculpt, r: ReturnType<typeof rng>) {
  s.bone(J.chest, () => {
    s.blob(0, 11.6, -0.6, [4.3, 2.5, 4.7], SHELL, { facet: true, seed: 3, lumps: 0.09, detail: 2, shade: [0.72, 1.08] });
    s.blob(0, 13, -0.6, [3.7, 1.35, 4.1], C.grass, { seed: 5, lumps: 0.06, shade: [0.72, 1.06] });
    const tree = (x: number, z: number, k: number) => s.at(x, 14.1 - (x * x + (z + 0.6) ** 2) * 0.055, z, () => { s.cyl(0, -0.3, 0, 0.16, 0.12, 0.9, C.bark, { seg: 7 }); for (let i = 0; i < 3; i++) s.cyl(0, 0.35 + i * 0.75, 0, 1.0 - i * 0.26, 0.06, 1.15, mix(C.pine, C.leaf, i * 0.12), { seg: 10, shade: [0.76, 1.08] }); }, { s: k, rx: (r() - 0.5) * 0.25, rz: (r() - 0.5) * 0.25 });
    tree(-1.9, 0.6, 1.15); tree(-2.4, -1.5, 0.85); tree(-0.9, -2.9, 1.25);
    if (s.mid) { tree(0.7, -3.2, 0.8); tree(2.6, -2.2, 0.95); tree(-1.1, 1.8, 0.7); }
    // The old lighthouse still blinks.
    s.at(1.5, 13.7, 0.2, () => {
      const bands = [C.white, C.red, C.white, C.red];
      bands.forEach((c, i) => s.cyl(0, i * 0.72, 0, 0.72 - i * 0.075, 0.645 - i * 0.075, 0.73, c, { seg: 14, bevel: 0.01 }));
      s.cyl(0, 2.86, 0, 0.62, 0.62, 0.14, C.ink, { seg: 14 }); s.ball(0, 3.25, 0, 0.3, pulse(0xffe08a), { seg: 10 });
      if (s.mid) for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.28; s.box(Math.sin(a) * 0.4, 2.98, Math.cos(a) * 0.4, 0.06, 0.6, 0.06, C.ink, { bevel: 0.01 }); }
      s.cyl(0, 3.56, 0, 0.6, 0.04, 0.55, C.red, { seg: 14 });
    }, { rz: -0.2, rx: 0.1 });
    // Somebody's boat.
    s.at(-0.2, 13.95, 2.5, () => { s.ball(0, 0, 0, [0.62, 0.55, 1.55], 0x3f77c4, { seg: 13, pow: 2.3, from: 0.5 }); s.ball(0, -0.03, 0, [0.52, 0.1, 1.4], C.woodLight, { seg: 13, pow: 2.3 }); if (s.mid) { s.box(0, -0.05, 0.4, 1.0, 0.08, 0.25, C.wood); s.tube([[0, -0.2, -0.3], [0.15, 1.7, -0.4]], [0.07, 0.05], C.wood, { seg: 6 }); s.cloth(3, 4, (u, v) => [0.1 + u * 0.9 * (1 - v), 0.4 + v * 1.2, -0.4 + Math.sin(u * 3) * 0.12], C.cream); } }, { rz: 0.45, rx: -0.25, ry: 0.5 });
    if (s.mid) for (let i = 0; i < 10; i++) { const a = i * 2.4, q = 1.2 + (i % 4) * 0.7; s.blob(Math.sin(a) * q, 13.95 - q * q * 0.06, -0.6 + Math.cos(a) * q, [0.42, 0.3, 0.42], i % 2 ? C.leaf : C.leafLight, { seed: i, detail: 1 }); }
  });
  // Crags along the spine.
  s.bone(trunk, () => {
    for (let i = 0; i < (s.mid ? 7 : 4); i++) { const z = -4.2 - i * (s.mid ? 0.72 : 1.3); s.at((i % 2 ? 1 : -1) * 0.75, 11.6 - i * (s.mid ? 0.36 : 0.62), z, () => s.blob(0, 0, 0, [0.95, 1.35 - i * 0.07, 0.8], i % 3 ? SHELL : lighter(SHELL, 0.12), { facet: true, seed: i + 3, lumps: 0.14, detail: 1 }), { rx: -0.45, rz: (i % 2 ? -1 : 1) * 0.35 }); }
    if (s.mid) for (const k of [1, -1]) for (let i = 0; i < 8; i++) { const z = -4.5 + i * 0.95, y = 8 + Math.sin(i * 2.2) * 1.3; s.at(k * (3.75 + Math.sin((i / 7) * Math.PI) * 0.6), y, z, () => { s.lathe(0, 0, 0, [[0.36, -0.1], [0.24, 0.24], [0.14, 0.26], [0.12, 0.12]], C.cream, { seg: 8 }); }, { rz: -k * (1.3 - (y - 8) * 0.25) }); }
    // Old anchors and chains never came off.
    if (s.mid) { const chain: V3[] = Array.from({ length: 15 }, (_, i) => { const a = -1.9 + (i / 14) * 3.1; return [Math.sin(a) * 4.45, 8.4 + Math.cos(a) * 4.3, -2.6 + Math.sin(i * 0.8) * 0.15]; }); chain.forEach((p, i) => s.at(p[0], p[1], p[2], () => s.tube([[0.28, 0, 0], [0, 0, 0.17], [-0.28, 0, 0], [0, 0, -0.17]], 0.075, metal(C.steelDark), { closed: true, seg: 5, smooth: 8 }), { rz: -(-1.9 + (i / 14) * 3.1), rx: (i % 2) * 1.57 })); }
  });
}
