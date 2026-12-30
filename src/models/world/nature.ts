import { Fine } from '../fine/fine';
import { TILE } from '../fine/tiles';
import { C, darker, lighter, primary, metal, pulse } from '../kit/paint';
import { rng } from '../kit/rng';
import { Motion, type Sculpt, type V3 } from '../kit/sculpt';
import type { Paint } from '../kit/paint';

/** Trees, rocks and plants. `v` picks one of a few shapes, and `primary` is the leaf colour. */

const leaf = primary();
const TAU = Math.PI * 2;

/** A round clump of leaves that falls off in winter. */
function clump(s: Sculpt, x: number, y: number, z: number, r: number | V3, o: Parameters<Sculpt['blob']>[5]) {
  s.shedding([x, y, z], () => s.blob(x, y, z, r, leaf, o));
}

const unit = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

/** Boughs of needles over the skirt of a pine: R wide at the hem and h high. */
export function boughs(s: Sculpt, r: () => number, R: number, h: number, paint: Paint, rings = s.fine ? 4 : 2) {
  if (!(s instanceof Fine)) return;
  s.of(TILE.leaf, () => {
    for (let j = 0; j < rings; j++) {
      const q = j / (rings + 0.6), at = R * (1 - q) ** 0.85, long = R * 0.4 * (1 - q * 0.45) + 0.1, wide = long * (s.fine ? 0.42 : 0.62), n = Math.max(6, Math.round((at * TAU) / (wide * 0.62)));
      for (let i = 0; i < n; i++) {
        const a = ((i + (j % 2) * 0.5 + (r() - 0.5) * 0.5) / n) * TAU, x = Math.sin(a), z = Math.cos(a), from = at - long * 0.72, dip = 0.42 + r() * 0.3, out = unit([x, -dip, z]);
        s.leaf([x * from, q * h + long * 0.42 + (r() - 0.5) * 0.08, z * from], out, unit([x * dip, 1, z * dip]), unit([x, 0.75, z]), long * (0.85 + r() * 0.35), wide, paint);
      }
    }
  });
}

/** What is left of a tree in winter. In summer all of this is hidden inside the leaves. */
function branches(s: Sculpt, r: () => number, count: number, from: number, step: number, reach: number, rise: number) {
  for (let i = 0; i < (s.mid ? count : Math.ceil(count * 0.6)); i++) {
    const a = i * 2.4 + r() * 0.7, y = from + i * step, L = reach * (0.8 + r() * 0.3) * (1 - i * 0.07), up = rise * (0.85 + r() * 0.3);
    const elbow: V3 = [Math.sin(a) * L * 0.55, y + up * 0.45, Math.cos(a) * L * 0.55];
    s.tube([[0, y, 0], elbow, [Math.sin(a + 0.25) * L, y + up, Math.cos(a + 0.25) * L]], [0.075, 0.05, 0.018], C.bark, { seg: 5 });
    if (s.mid) for (const side of [-0.8, 0.75]) s.tube([elbow, [elbow[0] + Math.sin(a + side) * L * 0.42, elbow[1] + up * 0.5, elbow[2] + Math.cos(a + side) * L * 0.42]], [0.04, 0.012], C.bark, { seg: 4 });
  }
}

export function treeOak(s: Sculpt, v: number) {
  const r = rng(v * 71 + 5);
  s.moving(Motion.sway, [0, 0.8, 0], () => {
    s.tube([[0, -0.1, 0], [0.04, 0.6, 0.02], [-0.02, 1.2, 0], [0, 1.9, 0]], [0.27, 0.18, 0.15, 0.1], C.bark, { seg: 7 });
    if (s.mid) for (let i = 0; i < 3; i++) {
      const a = i * 2.1 + r() * 0.8;
      s.tube([[0, 1.1, 0], [Math.sin(a) * 0.45, 1.75, Math.cos(a) * 0.45]], [0.09, 0.05], C.bark, { seg: 5 });
      s.tube([[Math.sin(a + 1) * 0.12, 0.22, Math.cos(a + 1) * 0.12], [Math.sin(a + 1) * 0.36, -0.04, Math.cos(a + 1) * 0.36]], [0.11, 0.06], C.bark, { seg: 5 });
    }
    s.tube([[0, 1.85, 0], [0.05, 2.5, 0.03], [-0.02, 3.2, 0]], [0.1, 0.06, 0.015], C.bark, { seg: 5 });
    branches(s, rng(v * 71 + 9), 6, 1.35, 0.2, 0.95, 0.95);
    clump(s, 0, 2.5, 0, [0.98, 0.9, 0.98], { seed: v, shade: [0.6, 1.1] });
    const n = s.mid ? 5 : 3;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + r() * 0.7, d = 0.52 + r() * 0.16, k = 0.5 + r() * 0.2;
      clump(s, Math.sin(a) * d, 2.05 + r() * 0.75, Math.cos(a) * d, [k, k * 0.86, k], { seed: v + i + 2, shade: [0.62, 1.12] });
    }
    clump(s, 0.12, 3.15, 0.05, [0.58, 0.55, 0.58], { seed: v + 9, shade: [0.8, 1.2] });
  });
}

export function treePine(s: Sculpt, v: number) {
  const r = rng(v * 37 + 11);
  s.moving(Motion.sway, [0, 0.8, 0], () => {
    s.cyl(0, -0.1, 0, 0.21, 0.12, 1.4, C.bark, { seg: 7 });
    const tiers = 4;
    for (let i = 0; i < tiers; i++) {
      const y = 0.75 + i * 0.78, R = 1.16 - i * 0.24;
      const pts = s.lod === 2 ? 6 : 9;
      const turn = r() * 3;
      // Each tier is a skirt with a ragged hem.
      s.at(0, y, 0, () => s.cloth(pts * 2, 3, (u, t) => {
        const a = u * Math.PI * 2 + turn;
        const k = Math.round(u * pts * 2) % 2 ? 1 : 0.8;
        const rad = R * (1 - t) ** 0.8 * (1 - (1 - k) * (1 - t));
        return [Math.sin(a) * rad, t * 1.25 - (k === 1 ? 0.14 : 0) * (1 - t), Math.cos(a) * rad] as V3;
      }, s.mid ? primary(0.78) : leaf, { shade: [0.68, 1.1], back: primary(0.45) }), { rx: (r() - 0.5) * 0.06 });
      s.at(0, y - 0.05, 0, () => boughs(s, r, R * 1.04, 1.25, i % 2 ? leaf : primary(0.88)));
    }
  });
}

/** Tall thin tree for street rows. */
export function treeStreet(s: Sculpt, v: number) {
  s.moving(Motion.sway, [0, 0.8, 0], () => {
    s.cyl(0, 0, 0, 0.12, 0.08, 1.5, C.bark, { seg: 7 });
    s.tube([[0, 1.45, 0], [0.02, 2.5, 0.02], [0, 3.6, 0]], [0.08, 0.055, 0.015], C.bark, { seg: 5 });
    branches(s, rng(v * 29 + 3), 6, 1.4, 0.27, 0.6, 0.75);
    clump(s, 0, 2.55, 0, [0.72, 1.35, 0.72], { seed: v, lumps: 0.07, shade: [0.6, 1.15] });
    if (s.mid) clump(s, 0.22, 1.95, 0.25, [0.5, 0.6, 0.5], { seed: v + 4, shade: [0.62, 1] });
  });
  if (s.mid) {
    s.cyl(0, 0, 0, 0.5, 0.5, 0.07, C.stoneDark, { seg: 12 });
    s.cyl(0, 0.05, 0, 0.42, 0.42, 0.04, C.dirt, { seg: 12 });
  }
}

export function treePalm(s: Sculpt, v: number) {
  const r = rng(v * 13 + 3);
  const lean = 0.5 + r() * 0.5;
  s.moving(Motion.sway, [0, 0.8, 0], () => {
    const top: V3 = [lean, 4.1, 0];
    s.tube([[0, -0.1, 0], [lean * 0.12, 1.2, 0], [lean * 0.45, 2.6, 0], top], [0.24, 0.17, 0.14, 0.12], 0xa9825a, { seg: 7, smooth: 9, shade: [0.8, 1.1] });
    if (s.fine) for (let i = 1; i < 9; i++) { const t = i / 9; s.cyl(lean * t * t, 4.1 * t - 0.05, 0, 0.2 - t * 0.06, 0.21 - t * 0.06, 0.05, 0x8a6643, { seg: 8, bevel: 0.01 }); }
    const n = s.mid ? 8 : 5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r() * 0.3, L = 1.55 + r() * 0.3, droop = 0.7 + r() * 0.5;
      s.at(top[0], top[1], top[2], () => s.cloth(6, 2, (u, t) => {
        const w = Math.sin(Math.min(1, u * 1.15 + 0.08) * Math.PI) * 0.3;
        return [(t - 0.5) * 2 * w, 0.35 * Math.sin(u * 2.2) - droop * u * u * 1.2 - Math.abs(t - 0.5) * w * 1.1, u * L] as V3;
      }, leaf, { back: primary(0.65) }), { ry: a });
      if (s instanceof Fine) s.at(top[0], top[1], top[2], () => s.of(TILE.leaf, () => {
        const k = s.fine ? 13 : 6, rib = (u: number): V3 => [0, 0.35 * Math.sin(u * 2.2) - droop * u * u * 1.2, u * L];
        s.tube([rib(0), rib(0.35), rib(0.7), rib(1)], [0.03, 0.026, 0.02, 0.008], primary(0.8), { seg: 4 });
        for (let j = 1; j < k; j++) for (const side of [-1, 1]) {
          const u = j / k, long = (0.2 + 0.42 * Math.sin(Math.min(1, u * 1.1 + 0.12) * Math.PI)) * 1.1, out = unit([side, -0.55, 0.75]);
          s.leaf([0, 0.35 * Math.sin(u * 2.2) - droop * u * u * 1.2 + 0.02, u * L], out, unit([side * 0.55, 1, 0]), unit([side * 0.4, 1, 0.1]), long, s.fine ? 0.11 : 0.2, j % 2 ? leaf : primary(0.86));
        }
      }), { ry: a });
    }
    if (s.mid) for (let i = 0; i < 3; i++) s.ball(top[0] + Math.sin(i * 2.1) * 0.16, top[1] - 0.12, Math.cos(i * 2.1) * 0.16, 0.12, 0x6b4a2c, { seg: 7 });
  });
}

export function treeDead(s: Sculpt, v: number) {
  const r = rng(v * 7 + 2);
  const c = 0x8b7866;
  s.tube([[0, -0.1, 0], [0.1, 1, 0], [-0.05, 2, 0.05], [0.2, 3, 0]], [0.24, 0.17, 0.11, 0.03], c, { seg: 6, smooth: 6 });
  for (let i = 0; i < (s.mid ? 6 : 3); i++) {
    const a = r() * 6.3, y = 1.1 + i * 0.28, L = 0.9 - i * 0.08;
    s.tube([[0, y, 0], [Math.sin(a) * L * 0.6, y + 0.3, Math.cos(a) * L * 0.6], [Math.sin(a + 0.3) * L, y + 0.75, Math.cos(a + 0.3) * L]], [0.08, 0.05, 0.015], c, { seg: 5 });
  }
}

export function bushModel(s: Sculpt, v: number) {
  const r = rng(v * 19 + 1);
  s.moving(Motion.sway, [0, 0, 0], () => {
    s.blob(0, 0.42, 0, [0.62, 0.5, 0.58], leaf, { seed: v, shade: [0.6, 1.1] });
    if (s.mid) for (let i = 0; i < 3; i++) { const a = i * 2.1 + r(); s.blob(Math.sin(a) * 0.42, 0.32, Math.cos(a) * 0.42, 0.36, leaf, { seed: v + i, detail: 1, shade: [0.62, 1.08] }); }
    if (s.fine && v % 2) for (let i = 0; i < 9; i++) { const a = r() * 6.3, e = r() * 1.1; s.ball(Math.sin(a) * Math.cos(e) * 0.66, 0.42 + Math.sin(e) * 0.5, Math.cos(a) * Math.cos(e) * 0.62, 0.05, v % 4 === 1 ? C.red : C.white, { seg: 6 }); }
  });
}

export function rock(s: Sculpt, v: number) {
  const r = rng(v * 31 + 8);
  s.blob(0, 0.32, 0, [0.72 + r() * 0.2, 0.5 + r() * 0.2, 0.62 + r() * 0.2], C.stone, { facet: true, lumps: 0.16, seed: v, detail: 1, shade: [0.68, 1.12] });
  if (s.mid) s.blob(0.66, 0.16, 0.32, [0.34, 0.27, 0.3], C.stoneDark, { facet: true, lumps: 0.16, seed: v + 3, detail: 1, shade: [0.75, 1.15] });
  if (s.fine && v % 2) s.blob(-0.1, 0.72, 0, [0.42, 0.12, 0.36], 0x86a85e, { seed: v, detail: 1 });
}

export function boulder(s: Sculpt, v: number) {
  s.blob(0, 1.1, 0, [1.7, 1.45, 1.5], C.stone, { facet: true, lumps: 0.14, seed: v + 20, detail: 2, shade: [0.62, 1.12] });
  s.blob(1.3, 0.55, 0.7, [0.85, 0.7, 0.8], C.stoneDark, { facet: true, lumps: 0.15, seed: v + 24, detail: 1, shade: [0.7, 1.12] });
  if (s.mid) s.blob(-1.1, 0.4, 0.95, [0.6, 0.5, 0.55], C.stone, { facet: true, lumps: 0.15, seed: v + 28, detail: 1, shade: [0.7, 1.12] });
}

/** Rock with a seam of ore for miners. v: 0 copper, 1 iron, 2 gold, 3 crystal. */
export function oreRock(s: Sculpt, v: number) {
  const ore = [metal(C.copper, 0.7), metal(0xb9c3cf, 0.7), metal(C.gold, 0.9), pulse(0x7fd4e8)][v % 4];
  s.blob(0, 0.6, 0, [1.05, 0.95, 0.9], C.stoneDark, { facet: true, lumps: 0.15, seed: v + 40, detail: 1, shade: [0.66, 1.1] });
  s.blob(0.75, 0.3, 0.4, [0.5, 0.42, 0.45], C.stone, { facet: true, lumps: 0.15, seed: v + 43, detail: 1, shade: [0.7, 1.1] });
  const r = rng(v + 90);
  const n = s.mid ? 9 : 4;
  for (let i = 0; i < n; i++) {
    const a = -1 + r() * 2.4, y = 0.35 + r() * 0.95, k = Math.sqrt(Math.max(0.1, 1 - ((y - 0.6) / 0.95) ** 2));
    const x = Math.sin(a) * 1.02 * k, z = Math.cos(a) * 0.88 * k;
    if (v % 4 === 3) s.at(x, y, z, () => s.cyl(0, -0.1, 0, 0.09, 0.02, 0.42 + r() * 0.25, ore, { seg: 6, bevel: 0.01 }), { rx: 0.9 * Math.cos(a), rz: -0.9 * Math.sin(a) });
    else s.blob(x, y, z, 0.13 + r() * 0.08, ore, { facet: true, detail: 0, seed: i });
  }
}

export function grassTuft(s: Sculpt, v: number) {
  const r = rng(v * 3 + 1);
  s.moving(Motion.sway, [0, 0, 0], () => {
    const n = s.fine ? 9 : 4;
    for (let i = 0; i < n; i++) {
      const a = r() * 6.3, d = r() * 0.16, h = 0.24 + r() * 0.24, x = Math.sin(a) * d, z = Math.cos(a) * d, w = 0.035;
      s.sheet([x - w * Math.cos(a), 0, z + w * Math.sin(a)], [x + w * Math.cos(a), 0, z - w * Math.sin(a)], [x * 2.1 + 0.004, h, z * 2.1], [x * 2.1 - 0.004, h, z * 2.1], primary(0.92 + r() * 0.16 > 1 ? 1 : 0.92), { shade: [0.7, 1.15] });
    }
  });
}

export function flowers(s: Sculpt, v: number) {
  const r = rng(v * 17 + 1);
  const colours = [C.red, C.yellow, C.pink, C.white, C.purple, C.coral];
  const c = colours[v % colours.length];
  s.moving(Motion.sway, [0, 0, 0], () => s.shedding([0, 0, 0], () => {
    for (let i = 0; i < (s.fine ? 7 : 4); i++) {
      const a = r() * 6.3, d = r() * 0.34, x = Math.sin(a) * d, z = Math.cos(a) * d, h = 0.2 + r() * 0.2;
      if (s.mid) s.tube([[x, 0, z], [x * 1.1, h, z * 1.1]], 0.014, C.leafDark, { seg: 4, caps: 'none' });
      if (s.fine) for (let p = 0; p < 5; p++) s.ball(x * 1.1 + Math.sin(p * 1.257) * 0.05, h, z * 1.1 + Math.cos(p * 1.257) * 0.05, [0.04, 0.02, 0.04], c, { seg: 6 });
      s.ball(x * 1.1, h + 0.01, z * 1.1, s.fine ? 0.03 : 0.08, s.fine ? C.yellow : c, { seg: 6 });
    }
    if (s.mid) s.blob(0, 0.05, 0, [0.36, 0.09, 0.36], C.leaf, { detail: 1, seed: v });
  }));
}

export function reeds(s: Sculpt, v: number) {
  const r = rng(v * 23 + 1);
  s.moving(Motion.sway, [0, 0, 0], () => {
    for (let i = 0; i < (s.mid ? 10 : 5); i++) {
      const x = (r() - 0.5) * 0.9, z = (r() - 0.5) * 0.6, h = 0.8 + r() * 0.7, l = (r() - 0.5) * 0.3;
      s.tube([[x, -0.3, z], [x + l * 0.4, h * 0.5, z], [x + l, h, z]], [0.022, 0.018, 0.008], i % 3 ? 0x7e9b4e : 0x9aac5a, { seg: 4 });
      if (i % 3 === 0 && s.mid) s.tube([[x + l * 0.85, h * 0.82, z], [x + l, h * 1.02, z]], 0.042, 0x7a4d2c, { seg: 6 });
    }
  });
}

export function log(s: Sculpt) {
  const end = lighter(C.woodLight, 0.2);
  s.at(0, 0.24, 0, () => {
    s.cyl(0, -0.9, 0, 0.24, 0.22, 1.8, C.bark, { seg: 9, bevel: 0.03 });
    for (const y of [-0.905, 0.885]) s.cyl(0, y, 0, 0.17, 0.17, 0.02, end, { seg: 9, bevel: 0.002 });
  }, { rz: Math.PI / 2 });
}

export function stump(s: Sculpt) {
  s.lathe(0, 0, 0, [[0.42, -0.05], [0.3, 0.12], [0.27, 0.36], [0.24, 0.4], [0, 0.4]], C.bark, { seg: 9 });
  s.cyl(0, 0.385, 0, 0.21, 0.21, 0.025, lighter(C.woodLight, 0.2), { seg: 9, bevel: 0.003 });
  if (s.fine) s.cyl(0, 0.4, 0, 0.12, 0.12, 0.016, C.woodLight, { seg: 9, bevel: 0.002 });
}

export function logPile(s: Sculpt) {
  for (const [x, y] of [[-0.5, 0], [0, 0], [0.5, 0], [-0.25, 0.42], [0.25, 0.42], [0, 0.84]]) s.at(x, y, 0, () => s.at(0, 0, 0, () => log(s), { ry: Math.PI / 2 }));
}

export function shell(s: Sculpt, v: number) {
  const c = [0xf6d7c0, 0xf2a7a0, 0xf3e6c8][v % 3];
  s.ball(0, 0.05, 0, [0.16, 0.08, 0.13], c, { seg: 10, shade: [0.8, 1.1] });
  if (s.fine) for (let i = -2; i <= 2; i++) s.tube([[0, 0.1, -0.09], [i * 0.035, 0.125, -0.01], [i * 0.058, 0.1, 0.075], [i * 0.066, 0.06, 0.115]], 0.013, darker(c, 0.14), { seg: 5 });
}

export function hay(s: Sculpt) {
  s.at(0, 0.6, 0, () => {
    s.cyl(0, -0.55, 0, 0.6, 0.6, 1.1, 0xe2bf62, { seg: 14, bevel: 0.06 });
    if (s.mid) for (const y of [-0.3, 0.25]) s.cyl(0, y, 0, 0.615, 0.615, 0.05, 0xb98f3c, { seg: 14, bevel: 0.01 });
    if (s.fine) for (const k of [-0.56, 0.54]) for (const q of [0.42, 0.24]) s.cyl(0, k, 0, q, q, 0.02, q > 0.3 ? 0xcfa94f : 0xe9cd7c, { seg: 14, bevel: 0.004 });
  }, { rz: Math.PI / 2 });
}
