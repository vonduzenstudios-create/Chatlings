import { C, darker, lighter, lit, metal } from '../kit/paint';
import type { Sculpt, V3 } from '../kit/sculpt';
import { headPoint } from './body';
import { FANCY_HATS } from './hatsFancy';
import { band, brim, feather, flower, peak, shell, tilted, type HatShape } from './hatKit';

const straw = (s: Sculpt) => {
  const c = 0xe8c66a;
  brim(s, 1.475, 0.24, 0.45, 0.02, c);
  s.lathe(0, 0, 0, [[0.283, 1.47], [0.275, 1.6], [0.235, 1.69], [0, 1.715]], c, { seg: 22, flat: 0.95 });
  s.lathe(0, 0, 0, [[0.288, 1.49], [0.292, 1.495], [0.286, 1.555], [0.27, 1.56]], C.red, { seg: 22, flat: 0.95 });
  if (s.fine) for (const r of [0.33, 0.38, 0.43]) s.lathe(0, 1.4965, 0, [[r, 0.002 - (r - 0.24) * 0.09], [r + 0.006, 0.006 - (r - 0.24) * 0.09], [r + 0.012, 0.001 - (r - 0.24) * 0.09]], 0xc9a34a, { seg: 26, flat: 0.96 });
};

export const HATS = {
  'straw-hat': { rim: 1.47, build: straw },
  'wool-cap': {
    rim: 1.44,
    build(s) {
      shell(s, 0xc8553f, 1.0, 1.3, 1.55, 1.13, 0.02);
      // Ribbed turn-up.
      band(s, 1.43, 0.085, 0xe0dccb, 1.18, -0.16);
      if (s.fine) tilted(s, 1.43, -0.16, () => { for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; s.at(Math.sin(a) * 0.303, 1.432, Math.cos(a) * 0.288, () => s.box(0, 0, 0, 0.026, 0.08, 0.02, 0xcfcab6, { bevel: 0.009 }), { ry: a }); } });
      s.blob(0, 1.725, -0.02, 0.07, 0xe0dccb, { lumps: 0.09, seed: 4 });
    },
  },
  'rain-hat': {
    rim: 1.45,
    build(s) {
      const c = { c: 0xf6c62f, shine: 0.25 };
      shell(s, c, 1.05, 1.3, 1.5, 1.14, 0.03);
      // Brim that dips lower at the back.
      s.cloth(26, 4, (u, v) => {
        const a = u * Math.PI * 2, k = Math.cos(a), r = 0.262 + v * (k < 0 ? 0.17 : 0.125);
        return [Math.sin(a) * r, 1.487 - v * (0.075 - k * 0.035), Math.cos(a) * r * 0.96];
      }, c, { closed: true, back: 0xd9a81f });
      if (s.fine) for (const a of [0, 1.57, -1.57]) s.tube([0.1, 0.6, 1.1].map((d) => headPoint(a, d, 1.15)).map((p): V3 => [p[0], p[1] + 0.02, p[2]]), 0.008, 0xd9a81f, { seg: 5, smooth: 6 });
    },
  },
  'party-hat': {
    rim: null,
    build(s) {
      const cs = [C.coral, C.yellow, C.teal, C.purple];
      const n = s.mid ? 6 : 2;
      for (let i = 0; i < n; i++) { const a = 0.165 * (1 - i / n), b = 0.165 * (1 - (i + 1) / n); s.cyl(0, 1.585 + (i * 0.36) / n, 0, a, Math.max(0.002, b), 0.36 / n + 0.001, cs[i % 4], { seg: 16, bevel: 0.001 }); }
      s.blob(0, 1.955, 0, 0.05, C.white, { lumps: 0.15, seed: 2, detail: 1 });
      if (s.fine) s.both(() => s.tube([[0.155, 1.6, 0.02], [0.266, 1.42, 0.045], [0.235, 1.2, 0.06], [0.03, 1.082, 0.12]], 0.005, C.white, { seg: 4, smooth: 9 }));
    },
  },
  'captains-cap': {
    rim: 1.47,
    build(s) {
      band(s, 1.465, 0.075, C.navy, 1.12);
      s.lathe(0, 0, 0, [[0.27, 1.535], [0.345, 1.6], [0.33, 1.645], [0.2, 1.685], [0, 1.69]], C.white, { seg: 24, flat: 0.98, smooth: true });
      peak(s, 0x1d2430, 1.468, 0.14, 0.35);
      if (s.mid) {
        s.tube([-1, -0.5, 0, 0.5, 1].map((k): V3 => [Math.sin(k) * 0.292, 1.488, Math.cos(k) * 0.285]), 0.011, metal(C.gold), { seg: 6, smooth: 8 });
        // Anchor badge.
        s.at(0, 1.575, 0.312, () => { s.tube([[0, 0.035, 0], [0, -0.035, 0.01]], 0.007, metal(C.gold), { seg: 5 }); s.tube([[-0.035, -0.01, 0], [-0.025, -0.032, 0.008], [0, -0.04, 0.01], [0.025, -0.032, 0.008], [0.035, -0.01, 0]], 0.007, metal(C.gold), { seg: 5, smooth: 8 }); s.box(0, 0.018, 0, 0.04, 0.01, 0.012, metal(C.gold), { centre: true }); }, { rx: 0.25 });
      }
    },
  },
  'top-hat': {
    rim: 1.49,
    build(s) {
      const c = 0x5d3c8f;
      brim(s, 1.505, 0.22, 0.385, -0.035, c, 0.024);
      s.lathe(0, 0, 0, [[0.262, 1.51], [0.248, 1.68], [0.282, 1.93], [0.272, 1.945], [0, 1.945]], { c, shine: 0.25 }, { seg: 24, flat: 0.96 });
      s.lathe(0, 0, 0, [[0.264, 1.527], [0.27, 1.53], [0.261, 1.6], [0.25, 1.605]], metal(C.gold, 0.5), { seg: 24, flat: 0.96 });
      feather(s, [0.255, 1.56, 0.03], 0x4fb4d8, 0x2f7fb0);
    },
  },
  'baseball-cap': {
    rim: 1.46,
    build(s) {
      const c = 0x3f77c4;
      shell(s, c, 1.2, 1.3, 1.5, 1.13, 0.02);
      peak(s, C.red, 1.472, 0.19, 0.22, 0.95);
      s.ball(0, 1.692, 0, [0.026, 0.014, 0.026], C.red, { seg: 8 });
      if (s.fine) {
        for (const a of [0.52, 1.57, 2.62]) for (const k of [-1, 1]) s.tube([0.15, 0.6, 1.0, 1.25].map((d): V3 => { const p = headPoint(a * k, d, 1.135); return [p[0], p[1] + 0.02 * (1 - (d / 1.3) ** 2), p[2]]; }), 0.004, darker(c, 0.3), { seg: 4, smooth: 7 });
        // A little fish on the front.
        s.at(0, 1.565, 0.258, () => { s.ball(0.008, 0, 0, [0.045, 0.028, 0.012], C.white, { seg: 9 }); s.slab(-0.048, 0, 0, [[0.012, 0], [-0.022, 0.028], [-0.022, -0.028]], 0.014, C.white, { bevel: 0.003 }); s.ball(0.03, 0.007, 0.01, 0.005, C.ink, { seg: 5 }); }, { rx: -0.42 });
      }
    },
  },
  'bucket-hat': {
    rim: 1.47,
    build(s) {
      const c = 0x8a9a5b;
      s.lathe(0, 0, 0, [[0.29, 1.47], [0.272, 1.6], [0.246, 1.665], [0.2, 1.685], [0, 1.69]], c, { seg: 22, flat: 0.95, shade: [0.9, 1.05] });
      s.lathe(0, 0, 0, [[0.27, 1.485], [0.385, 1.4], [0.392, 1.407], [0.33, 1.462], [0.289, 1.5]], darker(c, 0.08), { seg: 26, flat: 0.96 });
      s.lathe(0, 0, 0, [[0.286, 1.495], [0.294, 1.5], [0.29, 1.535], [0.28, 1.54]], lighter(c, 0.35), { seg: 22, flat: 0.95 });
      // Two fishing flies hooked in the band.
      if (s.fine) for (const [a, k] of [[0.7, C.red], [1.05, C.yellow]] as const) { s.ball(Math.sin(a) * 0.298, 1.52, Math.cos(a) * 0.283, 0.014, k, { seg: 7 }); s.tube([[Math.sin(a) * 0.3, 1.52, Math.cos(a) * 0.286], [Math.sin(a + 0.1) * 0.325, 1.55, Math.cos(a + 0.1) * 0.31]], [0.01, 0.003], C.white, { seg: 5 }); }
    },
  },
  headband: {
    rim: null,
    build(s) {
      tilted(s, 1.48, 0.12, () => {
        s.lathe(0, 0, 0, [[0.262, 1.455], [0.291, 1.462], [0.288, 1.505], [0.262, 1.512]], C.red, { seg: 24, flat: 0.95 });
        s.ball(0, 1.485, -0.3, [0.035, 0.03, 0.026], darker(C.red, 0.12), { seg: 8 });
        s.both((k) => s.cloth(3, 5, (u, v) => [0.01 + v * (k > 0 ? 0.075 : 0.05) + (u - 0.5) * 0.045 * (0.6 + v), 1.485 - v * (k > 0 ? 0.2 : 0.26), -0.31 - Math.sin(v * 2.4) * 0.05], C.red));
      });
    },
  },
  'flat-cap': {
    rim: 1.46,
    build(s) {
      const c = 0x8b7355;
      shell(s, c, 1.15, 1.3, 1.55, 1.12, 0);
      s.ball(0, 1.575, 0.03, [0.305, 0.082, 0.325], c, { seg: 22, pow: 2.3, shade: [0.82, 1.06] });
      peak(s, darker(c, 0.15), 1.492, 0.115, 0.3, 0.9);
      s.ball(0, 1.657, 0.02, [0.02, 0.012, 0.02], darker(c, 0.2), { seg: 7 });
      if (s.fine) for (const x of [-0.18, -0.09, 0, 0.09, 0.18]) s.tube([-0.2, -0.05, 0.12, 0.26].map((z): V3 => [x, 1.575 + 0.083 * Math.max(0, 1 - Math.abs(x / 0.305) ** 2.3 - Math.abs((z - 0.03) / 0.325) ** 2.3) ** (1 / 2.3), z]), 0.0035, darker(c, 0.3), { seg: 4, smooth: 6 });
    },
  },
  'newspaper-hat': {
    rim: 1.5,
    build(s) {
      const c = 0xeeeadd;
      s.cloth(28, 5, (u, v) => { const a = u * Math.PI * 2; return [Math.sin(a) * 0.335 * (1 - v), 1.49 + v * 0.34, Math.cos(a) * 0.29 * (1 - v)]; }, c, { closed: true, back: 0xcfcabb, shade: [0.92, 1] });
      s.cloth(28, 2, (u, v) => { const a = u * Math.PI * 2, f = Math.abs(Math.cos(a)); return [Math.sin(a) * (0.345 - v * 0.05), 1.47 + v * (0.02 + 0.115 * f), Math.cos(a) * (0.3 - v * 0.055)]; }, darker(c, 0.05), { closed: true });
      if (s.fine) for (let i = 0; i < 5; i++) for (const k of [-1, 1]) {
        const y = 1.625 + i * 0.03, t = (y - 1.49) / 0.34, w = 0.13 * (1 - t);
        s.at(k * w * 0.62, y, 0.29 * (1 - t) * 0.965, () => s.box(0, 0, 0, w, i ? 0.008 : 0.016, 0.004, 0x5c5a55, { bevel: 0.001 }), { rx: -0.7, ry: k * 0.16 });
      }
    },
  },
  'flower-crown': {
    rim: null,
    build(s) {
      const cs = [C.pink, C.white, C.coral, C.yellow, 0xb79be0];
      const at = (a: number, k = 1.17): V3 => headPoint(a, 1.02, k);
      s.tube(Array.from({ length: 16 }, (_, i) => at((i / 16) * Math.PI * 2, 1.13)), 0.016, C.leafDark, { closed: true, seg: 6 });
      const n = 11;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        flower(s, at(a), a, cs[i % cs.length], i % 2 ? 0.05 : 0.064, i % 5 === 3 ? C.orange : C.yellow);
        if (s.fine) { const b = a + Math.PI / n; const q = at(b, 1.15); s.at(q[0], q[1], q[2], () => s.ball(0, 0.02, 0, [0.02, 0.042, 0.01], i % 2 ? C.leaf : C.leafLight, { seg: 7 }), { ry: b, rx: 0.8, rz: i % 2 ? 0.5 : -0.5 }); }
      }
    },
  },
  'chef-hat': {
    rim: 1.47,
    build(s) {
      s.lathe(0, 0, 0, [[0.272, 1.465], [0.284, 1.47], [0.272, 1.64], [0.26, 1.645]], C.white, { seg: 22, flat: 0.96, shade: [0.94, 1] });
      s.ball(0, 1.72, 0, [0.27, 0.12, 0.26], 0xece8dc, { seg: 16 });
      const n = s.mid ? 8 : 5;
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + 0.2; s.ball(Math.sin(a) * 0.2, 1.735, Math.cos(a) * 0.19, [0.14, 0.115, 0.135], C.white, { seg: 11, shade: [0.82, 1.02] }); }
      s.ball(0, 1.8, 0, [0.2, 0.1, 0.19], C.white, { seg: 12 });
      if (s.fine) for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + 0.1; s.tube([[Math.sin(a) * 0.281, 1.5, Math.cos(a) * 0.27], [Math.sin(a) * 0.272, 1.64, Math.cos(a) * 0.261]], 0.006, 0xd9d5c8, { seg: 4 }); }
    },
  },
  'miners-helmet': {
    rim: 1.46,
    build(s) {
      const c = { c: C.orange, shine: 0.25 };
      shell(s, c, 1.18, 1.3, 1.45, 1.16, 0.035);
      s.lathe(0, 0, 0, [[0.27, 1.475], [0.345, 1.452], [0.352, 1.462], [0.3, 1.49]], c, { seg: 26, flat: 1.02 });
      s.tube([-1.2, -0.75, -0.3, 0, 0.3, 0.75, 1.2].map((d): V3 => { const p = headPoint(d < 0 ? Math.PI : 0, Math.abs(d), 1.165); return [0, p[1] + 0.035 * (1 - (d / 1.3) ** 2), p[2]]; }), 0.024, darker(C.orange, 0.12), { seg: 7, smooth: 12, flat: 0.8 });
      // Lamp.
      s.at(0, 1.575, 0.285, () => { s.cyl(0, -0.03, 0, 0.052, 0.062, 0.06, metal(C.steelDark), { seg: 14 }); s.cyl(0, 0.028, 0, 0.048, 0.044, 0.012, lit(C.lampLight, 3), { seg: 14, bevel: 0.004 }); }, { rx: Math.PI / 2 - 0.15 });
    },
  },
  beret: {
    rim: 1.5,
    build(s) {
      const c = 0xa8324a;
      s.lathe(0, 0, 0, [[0.262, 1.485], [0.276, 1.49], [0.27, 1.525], [0.255, 1.53]], darker(c, 0.25), { seg: 22, flat: 0.95 });
      s.at(0.03, 1.55, -0.01, () => {
        s.ball(0, 0.03, 0, [0.35, 0.088, 0.335], c, { seg: 24, shade: [0.78, 1.08] });
        s.tube([[0, 0.105, 0], [0.006, 0.155, 0]], [0.012, 0.009], c, { seg: 6 });
      }, { rz: -0.2, rx: -0.06 });
    },
  },
  bandana: {
    rim: 1.44,
    build(s) {
      const c = 0x2f8f93;
      shell(s, c, 1.17, 1.35, 1.75, 1.12, 0.01);
      band(s, 1.44, 0.035, darker(c, 0.18), 1.15, -0.09);
      s.ball(0.0, 1.4, -0.3, [0.045, 0.038, 0.034], darker(c, 0.12), { seg: 9 });
      s.both(() => s.cloth(3, 5, (u, v) => [0.015 + v * 0.09 + (u - 0.5) * 0.1 * v ** 0.6, 1.395 - v * 0.17, -0.31 - Math.sin(v * 2.6) * 0.045], c));
      if (s.fine) for (let i = 0; i < 22; i++) { const a = i * 2.4, d = 0.25 + ((i * 0.618) % 1) * 0.85, p = headPoint(a, d, 1.128); s.at(p[0], p[1] + 0.012, p[2], () => s.ball(0, 0, 0, [0.017, 0.017, 0.006], C.white, { seg: 7 }), { ry: a, rx: d - Math.PI / 2 }); }
    },
  },
  ...FANCY_HATS,
} satisfies Record<string, HatShape>;

