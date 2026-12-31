import { TILE } from '../fine/tiles';
import { C, darker, lighter, primary } from '../kit/paint';
import { rng } from '../kit/rng';
import { Motion, type Sculpt, type V3 } from '../kit/sculpt';

/** What fills the country between the places: trees for riverbanks and roadsides, thickets, meadows, and what farmers put round their fields. Pieces of hedge, wall and fence lie along x and are 4 m long. */

const TAU = Math.PI * 2;
const leaf = primary();
const HAY = 0xdcb75c, STEM = 0x7ba24c;

/** Curtains of thin branches that hang down to the ground, for the water's edge. */
export function treeWillow(s: Sculpt, v: number) {
  const r = rng(v * 41 + 6);
  s.moving(Motion.sway, [0, 0.8, 0], () => {
    s.tube([[0, -0.2, 0], [0.15, 1.1, 0.05], [-0.05, 2.4, 0], [0.1, 3.6, 0]], [0.5, 0.34, 0.27, 0.16], C.bark, { seg: 8 });
    for (let i = 0; i < (s.mid ? 5 : 3); i++) { const a = i * 1.35 + r(); s.tube([[0, 2.2, 0], [Math.sin(a) * 0.9, 3.5, Math.cos(a) * 0.9], [Math.sin(a) * 1.7, 4.1, Math.cos(a) * 1.7]], [0.17, 0.1, 0.04], C.bark, { seg: 5 }); }
    s.shedding([0, 4.2, 0], () => s.blob(0, 4.5, 0, [2.2, 1.35, 2.2], leaf, { seed: v, shade: [0.7, 1.12] }));
    const n = s.fine ? 64 : s.mid ? 36 : 12;
    for (let i = 0; i < n; i++) {
      const a = ((i + r() * 0.5) / n) * TAU, out = [2.7, 1.9, 2.35, 1.5][i % 4], x = Math.sin(a), z = Math.cos(a), low = 0.7 + r() * 1.1, wide = (s.fine ? 0.2 : s.mid ? 0.3 : 0.8) * (0.8 + r() * 0.4), k = 0.8 + r() * 0.2;
      const at = (d: number, y: number, w: number): [V3, V3] => [[x * d - z * w, y, z * d + x * w], [x * d + z * w, y, z * d - x * w]];
      const [a0, a1] = at(out * 0.6, 5.1, wide * 0.7), [b0, b1] = at(out, 3.9, wide), [c0, c1] = at(out * 1.08, low, wide * 0.35);
      s.shedding([x * out * 0.7, 4.2, z * out * 0.7], () => { s.sheet(a0, a1, b1, b0, primary(k), { shade: [0.9, 1.05] }); s.sheet(b0, b1, c1, c0, primary(k), { shade: [0.72, 0.95] }); });
    }
  });
}

/** Tall and narrow, for rows beside a road. */
export function treePoplar(s: Sculpt, v: number) {
  s.moving(Motion.sway, [0, 0.8, 0], () => {
    s.tube([[0, -0.2, 0], [0.03, 2, 0], [0, 9, 0]], [0.26, 0.18, 0.03], C.bark, { seg: 6 });
    for (let i = 0; i < (s.mid ? 4 : 2); i++) { const y = 1.7 + i * (s.mid ? 2 : 4.2), R = [0.85, 1.05, 0.85, 0.5][s.mid ? i : i * 2]; s.shedding([0, y + 1.2, 0], () => s.blob(Math.sin(i * 2 + v) * 0.12, y + (s.mid ? 1.3 : 2), Math.cos(i * 2 + v) * 0.12, [R, s.mid ? 1.75 : 2.9, R], leaf, { seed: v + i, detail: 1, lumps: 0.08, shade: [0.66, 1.12] })); }
  });
}

/** A thorny bush full of flowers, yellow or white. */
export function gorse(s: Sculpt, v: number) {
  const r = rng(v * 13 + 4), c = [0xf3c92f, 0xf6d44c, 0xf4efe2, 0xeec02c][v % 4];
  s.moving(Motion.sway, [0, 0, 0], () => {
    const lumps: [number, number, number, number][] = [[0, 0.55, 0, 0.72], [0.55, 0.4, 0.25, 0.5], [-0.5, 0.42, 0.3, 0.52], [-0.05, 0.36, -0.58, 0.48]];
    for (const [i, [x, y, z, k]] of lumps.slice(0, s.mid ? 4 : 2).entries()) s.blob(x, y, z, [k, k * 0.9, k], primary(0.86), { seed: v * 5 + i, detail: 1, shade: [0.58, 1] });
    s.of(TILE.none, () => {
      for (let i = 0; i < (s.fine ? 96 : s.mid ? 44 : 11); i++) {
        const [x, y, z, k] = lumps[i % (s.mid ? 4 : 2)], a = r() * TAU, h = 0.1 + r() * 0.88, q = Math.sqrt(1 - h * h), size = s.fine ? 0.062 : s.mid ? 0.085 : 0.16;
        s.ball(x + Math.sin(a) * q * k, y + h * k * 0.92, z + Math.cos(a) * q * k, size, c, { seg: 5 });
      }
    });
  });
}

/** Grass that nobody has mown, up to the hip. */
export function tallGrass(s: Sculpt, v: number) {
  const r = rng(v * 7 + 3), n = s.fine ? 90 : s.mid ? 40 : 12;
  s.moving(Motion.sway, [0, 0, 0], () => {
    for (let i = 0; i < n; i++) {
      const a = r() * TAU, d = Math.sqrt(r()) * 0.95, x = Math.sin(a) * d, z = Math.cos(a) * d, h = (0.55 + r() * 0.5) * (1.15 - d * 0.4), w = s.fine ? 0.045 : s.mid ? 0.075 : 0.2, t = r() * TAU, u = Math.cos(t) * w, q = Math.sin(t) * w, lean = 0.14 + r() * 0.2, lx = x + Math.sin(a) * lean, lz = z + Math.cos(a) * lean;
      s.sheet([x - u, -0.05, z - q], [x + u, -0.05, z + q], [lx + u * 0.15, h, lz + q * 0.15], [lx - u * 0.15, h, lz - q * 0.15], primary(0.86 + r() * 0.14), { shade: [0.74, 1.15] });
      // Some have an ear of seeds.
      if (s.mid && i % 4 === 0) s.of(TILE.none, () => s.tube([[lx, h * 0.92, lz], [lx * 1.02, h + 0.14, lz * 1.02]], [0.028, 0.008], 0xd9c67e, { seg: 4 }));
    }
  });
}

export function heather(s: Sculpt, v: number) {
  const r = rng(v * 11 + 2);
  s.moving(Motion.sway, [0, 0, 0], () => {
    const lumps: [number, number, number][] = Array.from({ length: s.mid ? 5 : 2 }, (_, i) => { const a = i * 1.26 + r(), d = i ? 0.55 : 0; return [Math.sin(a) * d, Math.cos(a) * d, 0.34 + r() * 0.14]; });
    for (const [i, [x, z, k]] of lumps.entries()) s.blob(x, 0.14, z, [k * 1.25, k * 0.8, k * 1.25], 0x5f7148, { seed: v + i, detail: 1, shade: [0.6, 1] });
    s.of(TILE.none, () => {
      for (let i = 0; i < (s.fine ? 120 : s.mid ? 48 : 9); i++) {
        const [x, z, k] = lumps[i % lumps.length], a = r() * TAU, d = Math.sqrt(r()) * k * 1.1, px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d, y = 0.12 + Math.sqrt(Math.max(0, 1 - (d / (k * 1.3)) ** 2)) * k * 0.72;
        s.cyl(px, y, pz, s.fine ? 0.048 : s.mid ? 0.07 : 0.15, 0.01, s.mid ? 0.2 : 0.26, primary(0.85 + r() * 0.15), { seg: 4 });
      }
    });
  });
}

/** A patch of flowers of two or three kinds, about as wide as two people are tall. */
export function wildflowers(s: Sculpt, v: number) {
  const r = rng(v * 29 + 1), sets = [[C.red, C.white, 0x6b86d8], [C.yellow, C.white, C.yellow], [C.purple, C.pink, C.white], [0x6b86d8, C.yellow, C.white], [C.coral, C.yellow, C.red], [C.pink, C.white, C.purple]][v % 6];
  s.moving(Motion.sway, [0, 0, 0], () => s.shedding([0, 0, 0], () => {
    for (let i = 0; i < (s.fine ? 44 : s.mid ? 30 : 12); i++) {
      const a = r() * TAU, d = Math.sqrt(r()) * 1.35, x = Math.sin(a) * d, z = Math.cos(a) * d, h = 0.26 + r() * 0.34, c = sets[Math.floor(r() * 3)];
      if (s.fine) s.tube([[x, -0.03, z], [x * 1.02, h, z * 1.02]], 0.011, STEM, { seg: 3, caps: 'none' });
      if (s.mid) s.sheet([x - 0.05, 0, z], [x + 0.05, 0, z + 0.02], [x + 0.1, h * 0.62, z + 0.06], [x + 0.07, h * 0.62, z + 0.05], STEM, { shade: [0.7, 1.1] });
      const big = 0.75 + r() * 0.6;
      if (s.fine) { for (let p = 0; p < 5; p++) s.ball(x * 1.02 + Math.sin(p * 1.257) * 0.05 * big, h, z * 1.02 + Math.cos(p * 1.257) * 0.05 * big, [0.042 * big, 0.018, 0.042 * big], c, { seg: 5 }); s.ball(x * 1.02, h + 0.015, z * 1.02, 0.028 * big, C.yellow, { seg: 5 }); }
      else s.ball(x * 1.02, h, z * 1.02, [(s.mid ? 0.085 : 0.14) * big, 0.05, (s.mid ? 0.085 : 0.14) * big], c, { seg: 5 });
    }
  }));
}

/** Stones piled up without mortar, some with moss. */
export function stoneWall(s: Sculpt, v: number) {
  const r = rng(v * 17 + 9), tones = [C.stone, darker(C.stone, 0.14), C.stoneLight, 0xb3aa98, 0x99958a];
  s.box(0, -0.35, 0, 4.06, 1.1, 0.44, darker(C.stone, 0.42), { taper: [1, 0.8] });
  if (!s.mid) { s.box(0, 0.75, 0, 4.1, 0.2, 0.52, C.stoneLight); return; }
  const rows = s.fine ? 4 : 3, high = 0.74 / rows;
  for (let j = 0; j < rows; j++) for (const side of [-1, 1]) for (let x = -2.02 + (j % 2) * -0.12; x < 1.98;) {
    const w = Math.min((s.fine ? 0.3 : 0.5) + r() * 0.36, 2.06 - x);
    if (w > 0.12) s.box(x + w / 2, j * high - (j ? 0 : 0.2), side * (0.2 - j * 0.018), w - 0.025, high - 0.015 + (j ? 0 : 0.2), 0.17 + r() * 0.05, tones[Math.floor(r() * 5)], { bevel: 0.035 });
    x += w;
  }
  // The stones on top stand on edge.
  for (let x = -1.96; x < 1.98;) { const w = (s.fine ? 0.13 : 0.24) + r() * 0.12; s.box(x + w / 2, 0.73, 0, w - 0.02, 0.17 + r() * 0.12, 0.46 + r() * 0.06, tones[Math.floor(r() * 5)], { bevel: 0.035 }); x += w; }
  for (let i = 0; i < 3; i++) s.blob(-1.6 + r() * 3.2, 0.93, (r() - 0.5) * 0.2, [0.28 + r() * 0.2, 0.06, 0.2], 0x86a85e, { seed: v + i, detail: 1 });
}

/** Two rough rails between posts. */
export function railFence(s: Sculpt, v: number) {
  const r = rng(v * 5 + 7), grey = 0x9c8468;
  for (const x of [-1.98, 0]) s.at(x, 0, 0, () => s.cyl(0, -0.4, 0, 0.085, 0.07, 1.55 + r() * 0.12, darker(grey, 0.18), { seg: 6 }), { rz: (r() - 0.5) * 0.09, rx: (r() - 0.5) * 0.09 });
  for (const y of [0.42, 0.86]) { const sag = (r() - 0.5) * 0.1; s.tube([[-2.1, y, 0.06], [0, y + sag, 0.08], [2.1, y, 0.06]], 0.055, y > 0.6 ? grey : lighter(grey, 0.1), { seg: s.mid ? 6 : 4, caps: 'flat' }); }
}

/** Leaves its ends free, so that it can close a gap of 4 m in a wall. */
export function fieldGate(s: Sculpt) {
  for (const x of [-1.85, 1.85]) s.box(x, -0.3, 0, 0.2, 1.75, 0.2, C.woodDark, { bevel: 0.03 });
  for (let i = 0; i < 5; i++) s.box(0, 0.2 + i * 0.22, 0, 3.4, 0.1, 0.06, C.wood, { bevel: 0.015 });
  for (const x of [-1.64, 1.64]) s.box(x, 0.15, 0.04, 0.1, 1.1, 0.06, C.wood, { bevel: 0.015 });
  s.at(0, 0.72, 0.05, () => s.box(0, 0, 0, 3.35, 0.09, 0.05, C.wood, { centre: true, bevel: 0.015 }), { rz: 0.27 });
}

/** A shaggy hedge, with a tree's worth of twigs in some places and none in others. */
export function hedgerow(s: Sculpt, v: number) {
  const r = rng(v * 31 + 5), n = s.mid ? 5 : 3;
  s.moving(Motion.sway, [0, 0.4, 0], () => {
    for (let i = 0; i < n; i++) {
      const x = -1.75 + (i / (n - 1)) * 3.5, h = 0.62 + r() * 0.3;
      s.blob(x, h, (r() - 0.5) * 0.24, [s.mid ? 0.72 : 1.1, h + 0.12, 0.62 + r() * 0.16], primary(0.84 + r() * 0.16), { seed: v * 7 + i, detail: 1, shade: [0.58, 1.12] });
    }
    if (s.fine && v % 2) s.of(TILE.none, () => { for (let i = 0; i < 16; i++) s.ball(-1.9 + r() * 3.8, 0.5 + r() * 0.8, (r() < 0.5 ? -1 : 1) * (0.62 + r() * 0.06), 0.045, v % 4 === 1 ? C.red : C.white, { seg: 5 }); });
  });
}

/** Hay piled up round a pole, taller than a person. */
export function haystack(s: Sculpt, v: number) {
  const r = rng(v * 3 + 8);
  s.cyl(0, 2.6, 0, 0.06, 0.05, 1.1, C.woodDark, { seg: 5 });
  s.lathe(0, 0, 0, [[1.45, -0.1], [1.6, 0.5], [1.42, 1.5], [0.85, 2.5], [0.2, 3.05], [0, 3.1]], HAY, { seg: 14, smooth: true, shade: [0.72, 1.08] });
  if (s.mid) for (let i = 0; i < (s.fine ? 110 : 40); i++) {
    const a = r() * TAU, h = r(), y = 0.1 + h * 2.6, d = 1.62 * Math.sqrt(1 - (h * 0.94) ** 2) + 0.02, x = Math.sin(a), z = Math.cos(a), w = s.fine ? 0.05 : 0.09;
    s.sheet([x * d - z * w, y, z * d + x * w], [x * d + z * w, y, z * d - x * w], [x * (d + 0.16) + z * w * 0.5, y - 0.42, z * (d + 0.16) - x * w * 0.5], [x * (d + 0.16) - z * w * 0.5, y - 0.42, z * (d + 0.16) + x * w * 0.5], i % 3 ? HAY : darker(HAY, 0.14));
  }
}

export function milestone(s: Sculpt) {
  s.slab(0, -0.25, 0, [[-0.27, 0], [0.27, 0], [0.27, 0.95], [0.16, 1.13], [-0.16, 1.13], [-0.27, 0.95]], 0.24, C.stoneLight, { bevel: 0.05 });
  if (s.mid) for (const [y, w] of [[0.62, 0.3], [0.48, 0.2]]) s.box(0, y, 0.12, w, 0.06, 0.02, C.stoneDark, { bevel: 0.005 });
}

/** Blown over long ago, with its roots in the air. */
export function fallenTree(s: Sculpt, v: number) {
  const r = rng(v * 19 + 5);
  s.tube([[-2.6, 0.55, 0], [-1, 0.42, 0.06], [1, 0.34, -0.05], [3, 0.24, 0.1]], [0.42, 0.34, 0.27, 0.14], C.bark, { seg: 8, caps: 'flat' });
  for (let i = 0; i < (s.mid ? 9 : 5); i++) { const a = (i / (s.mid ? 9 : 5)) * TAU + r() * 0.4, l = 0.7 + r() * 0.45; s.tube([[-2.5, 0.55, 0], [-2.75, 0.55 + Math.cos(a) * l * 0.6, Math.sin(a) * l * 0.6], [-2.6 - r() * 0.3, Math.max(-0.1, 0.55 + Math.cos(a) * l), Math.sin(a) * l]], [0.16, 0.1, 0.03], darker(C.bark, 0.1), { seg: 5 }); }
  for (let i = 0; i < (s.mid ? 4 : 2); i++) { const x = 0.2 + i * 0.75, k = i % 2 ? 1 : -1; s.tube([[x, 0.36, 0], [x + 0.35, 0.8, k * 0.35], [x + 0.6, 1.1 + r() * 0.2, k * 0.6]], [0.11, 0.06, 0.02], C.bark, { seg: 5 }); }
  if (s.mid) for (let i = 0; i < 4; i++) s.blob(-1.9 + i * 0.95, 0.76 - i * 0.07, (r() - 0.5) * 0.2, [0.45, 0.08, 0.2], 0x86a85e, { seed: v + i, detail: 1 });
}
