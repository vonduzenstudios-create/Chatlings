import { C, darker, lighter, metal, mix, pulse } from '../kit/paint';
import { Motion, type V3 } from '../kit/sculpt';
import { headPoint } from './body';
import { band, feather, gem, horns, shell, star, tilted, type HatShape } from './hatKit';

/** Rare, Epic and Legendary hats. */
export const FANCY_HATS = {
  'cowboy-hat': {
    rim: 1.48,
    build(s) {
      const c = 0x9a6a3e;
      // The brim rolls up at the sides and dips at the front and back.
      s.cloth(32, 5, (u, v) => {
        const a = u * Math.PI * 2, side = Math.sin(a) ** 2, r = 0.26 + v * (0.2 - side * 0.035);
        return [Math.sin(a) * r, 1.49 + side * v * v * 0.13 - (1 - side) * v * v * 0.05, Math.cos(a) * r * 1.04];
      }, c, { closed: true, back: darker(c, 0.2) });
      s.cloth(26, 7, (u, v) => {
        const a = u * Math.PI * 2, r = v < 0.72 ? 0.282 - v * 0.075 : 0.228 * (1 - ((v - 0.72) / 0.28) ** 1.5);
        const x = Math.sin(a) * r, z = Math.cos(a) * r * 1.02, top = Math.min(1, v / 0.72);
        const pinch = 1 - 0.28 * top * Math.max(0, Math.cos(a)) ** 3;
        return [x * pinch, 1.49 + top * 0.265 - (v > 0.72 ? 0.075 * Math.max(0, 1 - Math.abs(x) / 0.12) * Math.min(1, (v - 0.72) / 0.12) : 0), z];
      }, c, { closed: true, centre: [0, 1.5, 0], shade: [0.88, 1.06] });
      s.lathe(0, 0, 0, [[0.278, 1.5], [0.287, 1.505], [0.279, 1.545], [0.268, 1.55]], darker(c, 0.5), { seg: 24, flat: 1.02 });
      if (s.fine) star(s, 0, 1.527, 0.292, 0.03, metal(C.gold));
    },
  },
  'viking-helmet': {
    rim: 1.46,
    build(s) {
      const steel = metal(C.steel, 0.7);
      shell(s, steel, 1.2, 1.33, 1.6, 1.15, 0.03);
      band(s, 1.45, 0.06, metal(C.brass, 0.6), 1.18, -0.05);
      s.tube([-1.3, -0.8, -0.3, 0, 0.3, 0.8, 1.15].map((d): V3 => { const p = headPoint(d < 0 ? Math.PI : 0, Math.abs(d), 1.16); return [0, p[1] + 0.03 * (1 - (d / 1.3) ** 2), p[2]]; }), 0.026, metal(C.brass, 0.6), { seg: 7, smooth: 12, flat: 0.6 });
      s.box(0, 1.37, 0.297, 0.045, 0.11, 0.02, metal(C.brass, 0.6), { bevel: 0.007, taper: [1.3, 1] });
      s.both(() => s.at(0.285, 1.53, 0, () => s.cyl(0, 0, 0, 0.068, 0.058, 0.04, metal(C.brass, 0.6), { seg: 12 }), { rz: -1.25 }));
      horns(s, [[0.3, 1.535, 0], [0.4, 1.565, 0.01], [0.475, 1.67, 0.02], [0.455, 1.82, 0.03]], 0.054, 0xf0e4c8);
      if (s.fine) for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * Math.PI * 2; tilted(s, 1.45, -0.05, () => s.ball(Math.sin(a) * 0.309, 1.482, Math.cos(a) * 0.294, 0.011, metal(C.steel), { seg: 6 })); }
    },
  },
  'propeller-cap': {
    rim: 1.46,
    build(s) {
      const cs = [C.red, C.yellow, C.blue, C.green, C.red, C.yellow, C.blue, C.green];
      cs.forEach((c, i) => s.cloth(4, 6, (u, v) => {
        const p = headPoint(((i + u) / cs.length) * Math.PI * 2, 0.02 + v * 1.2, 1.13);
        return [p[0], p[1] + 0.02 * (1 - v * v), p[2]];
      }, c, { centre: [0, 1.36, 0], shade: [0.88, 1.03] }));
      s.cloth(14, 3, (u, v) => { const a = (u * 2 - 1) * 0.9, r = 0.275 + v * 0.13 * Math.cos(a); return [Math.sin(a) * r, 1.49 - v * 0.03, Math.cos(a) * r * 0.97]; }, C.blue);
      s.cyl(0, 1.685, 0, 0.022, 0.012, 0.085, metal(C.steelDark), { seg: 8 });
      s.moving(Motion.spinY, [0, 1.77, 0], () => {
        s.both(() => s.at(0.085, 1.772, 0, () => s.ball(0, 0, 0, [0.085, 0.01, 0.034], C.red, { seg: 10 }), { rx: 0.4 }));
        s.ball(0, 1.774, 0, [0.024, 0.018, 0.024], C.yellow, { seg: 8 });
      });
    },
  },
  'frog-hood': {
    rim: 1.12,
    build(s) {
      const c = 0x6cb552;
      shell(s, c, 0.98, 2.0, 2.45, 1.15, 0.01);
      // Rolled edge around the face.
      s.tube(Array.from({ length: 15 }, (_, i): V3 => { const a = -1.75 + (i / 14) * 3.5, k = Math.cos(a); const d = k > 0 ? 2.0 + (0.98 - 2.0) * k ** 1.5 : 2.0; return headPoint(a, d, 1.13); }), 0.026, darker(c, 0.12), { seg: 7, smooth: 26 });
      s.both(() => {
        s.ball(0.15, 1.655, 0.12, [0.088, 0.088, 0.08], c, { seg: 14 });
        s.ball(0.154, 1.665, 0.158, [0.066, 0.066, 0.054], C.white, { seg: 12 });
        s.ball(0.156, 1.665, 0.2, [0.034, 0.042, 0.018], C.ink, { seg: 9 });
        if (s.fine) { s.ball(0.168, 1.682, 0.216, 0.01, C.white, { seg: 5 }); s.ball(0.038, 1.625, 0.232, [0.009, 0.007, 0.006], darker(c, 0.5), { seg: 5 }); }
      });
      s.bone(2, () => s.lathe(0, 0, 0, [[0.2, 0.985], [0.215, 1.0], [0.18, 1.05], [0.13, 1.08]], c, { seg: 18, flat: 0.82, smooth: true }));
    },
  },
  'fish-hat': {
    rim: 1.47,
    build(s) {
      const c = 0x5b93c9, belly = 0xe6eef0;
      // Swallowing the wearer from the top.
      shell(s, c, 1.12, 1.3, 1.6, 1.2, 0.1);
      s.tube(Array.from({ length: 20 }, (_, i): V3 => { const a = (i / 20) * Math.PI * 2, k = Math.cos(a); return headPoint(a, k > 0 ? 1.3 - 0.18 * k ** 1.5 : 1.3 - 0.3 * k, 1.19); }), 0.036, 0xf0b9a0, { closed: true, seg: 8 });
      s.both(() => {
        s.ball(0.225, 1.6, 0.13, [0.05, 0.068, 0.068], C.white, { seg: 12 });
        s.ball(0.262, 1.602, 0.142, [0.022, 0.038, 0.038], C.ink, { seg: 9 });
        if (s.mid) s.cloth(5, 3, (u, v) => [0.31 + v * 0.13, 1.5 + (u - 0.5) * 0.15 * (0.4 + v) - v * 0.05, -0.06 - v * 0.11], darker(c, 0.2));
      });
      s.tube([[0, 1.62, -0.2], [0, 1.72, -0.33], [0, 1.88, -0.38]], [0.19, 0.1, 0.035], c, { seg: 12, smooth: 6, flat: 0.72 });
      s.at(0, 1.88, -0.385, () => s.slab(0, 0, 0, [[0, -0.05], [0.05, 0.03], [0.17, 0.12], [0.13, 0.17], [0, 0.09], [-0.13, 0.17], [-0.17, 0.12], [-0.05, 0.03]], 0.028, darker(c, 0.2), { bevel: 0.01, smooth: true }), { rx: -0.25 });
      s.at(0, 1.72, 0, () => s.slab(0, 0, 0, [[0.14, 0], [0.05, 0.12], [-0.08, 0.15], [-0.19, 0.08], [-0.18, -0.02]], 0.022, darker(c, 0.2), { bevel: 0.008, smooth: true }), { ry: Math.PI / 2 * -1 });
      if (s.fine) for (let i = 0; i < 9; i++) for (const k of [-1, 1]) { const a = k * (1.1 + (i % 3) * 0.42), d = 0.72 + Math.floor(i / 3) * 0.2, p = headPoint(a + (Math.floor(i / 3) % 2) * 0.2 * k, d, 1.2); s.ball(p[0], p[1] + 0.05, p[2], [0.018, 0.022, 0.018], mix(c, belly, 0.55), { seg: 6 }); }
    },
  },
  'pirate-hat': {
    rim: 1.48,
    build(s) {
      const c = 0x2a2c38;
      s.ball(0, 1.53, 0, [0.29, 0.2, 0.26], c, { seg: 18, pow: 2.3 });
      for (const z of [1, -1]) s.cloth(18, 4, (u, v) => {
        const t = u * 2 - 1, x = t * 0.43, hi = 0.325 * (1 - Math.abs(t) ** 1.9);
        return [x, 1.485 + v * hi - (1 - Math.abs(t)) * 0.0, z * ((0.29 - v * 0.055) * Math.sqrt(Math.max(0, 1 - t * t * 0.985)) + 0.012)];
      }, c, { shade: [0.95, 1.1] });
      for (const z of [1, -1]) s.tube(Array.from({ length: 13 }, (_, i): V3 => { const t = (i / 12) * 2 - 1; return [t * 0.43, 1.485 + 0.325 * (1 - Math.abs(t) ** 1.9), z * (0.235 * Math.sqrt(Math.max(0, 1 - t * t * 0.985)) + 0.012)]; }), 0.014, metal(C.gold, 0.5), { seg: 6, smooth: 22 });
      if (s.mid) s.at(0, 1.63, 0.272, () => {
        s.ball(0, 0.012, 0, [0.056, 0.05, 0.018], C.white, { seg: 12 });
        s.box(0, -0.055, 0, 0.056, 0.03, 0.022, C.white, { bevel: 0.007 });
        s.both(() => { s.ball(0.021, 0.004, 0.015, [0.015, 0.017, 0.008], c, { seg: 7 }); s.at(0, -0.062, -0.004, () => { s.tube([[-0.085, 0, 0], [0.085, 0, 0]], 0.009, C.white, { seg: 5 }); s.ball(0.088, 0, 0, 0.015, C.white, { seg: 6 }); s.ball(-0.088, 0, 0, 0.015, C.white, { seg: 6 }); }, { rz: 0.42 }); });
      }, { rx: -0.17 });
      feather(s, [0.24, 1.6, -0.06], C.red, darker(C.red, 0.25), 0.95, -0.6);
    },
  },
  crown: {
    rim: 1.5,
    build(s) {
      const gold = metal(C.gold, 0.85);
      s.ball(0, 1.57, 0, [0.25, 0.15, 0.24], 0xa8324a, { seg: 16, pow: 2.2 });
      s.lathe(0, 0, 0, [[0.268, 1.485], [0.288, 1.49], [0.288, 1.515], [0.28, 1.525], [0.286, 1.6], [0.27, 1.6]], gold, { seg: 24, flat: 0.95 });
      const n = 8;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, x = Math.sin(a) * 0.282, z = Math.cos(a) * 0.268;
        s.at(x, 1.59, z, () => { s.slab(0, 0, 0, [[-0.085, -0.01], [0.085, -0.01], [0.045, 0.055], [0, 0.15], [-0.045, 0.055]], 0.022, gold, { bevel: 0.006 }); s.ball(0, 0.158, 0, 0.022, gold, { seg: 8 }); }, { ry: a, rx: 0.08 });
        if (s.mid) gem(s, Math.sin(a) * 0.291, 1.562, Math.cos(a) * 0.277, 0.024, pulse([C.red, 0x4aa8ff, 0x57c878][i % 3]));
      }
    },
  },
  'knight-helm': {
    rim: 0,
    build(s) {
      const steel = metal(0xa9b4c2, 0.85), dark = metal(C.steelDark, 0.7);
      shell(s, steel, 1.08, 2.05, 2.4, 1.17, 0.02);
      s.tube(Array.from({ length: 15 }, (_, i): V3 => { const a = -1.7 + (i / 14) * 3.4, k = Math.cos(a); return headPoint(a, k > 0 ? 2.05 - 0.97 * k ** 1.5 : 2.05, 1.165); }), 0.018, metal(C.gold, 0.7), { seg: 6, smooth: 26 });
      // Raised visor.
      s.cloth(16, 4, (u, v) => { const p = headPoint((u * 2 - 1) * 1.35, 0.95 - v * 0.42, 1.24 + Math.sin(v * Math.PI) * 0.06); return [p[0], p[1] + 0.015, p[2]]; }, steel, { back: dark });
      if (s.fine) for (let i = -3; i <= 3; i++) { const p = headPoint(i * 0.16, 0.76, 1.305); s.at(p[0], p[1] + 0.01, p[2], () => s.box(0, -0.02, 0, 0.014, 0.05, 0.012, C.ink, { bevel: 0.003 }), { ry: i * 0.16, rx: -0.75 }); }
      s.both(() => s.ball(0.305, 1.44, 0.02, [0.02, 0.04, 0.04], metal(C.gold, 0.7), { seg: 10 }));
      // Plume.
      const n = s.fine ? 9 : 5;
      for (let i = 0; i < n; i++) { const t = i / (n - 1), a = 0.3 - t * 2.2; s.ball(0, 1.42 + Math.cos(a) * 0.36, Math.sin(a) * 0.36, [0.04 + 0.012 * Math.sin(t * 3), 0.085, 0.085], i % 2 ? C.red : darker(C.red, 0.12), { seg: 9 }); }
    },
  },
  'wizard-hat': {
    rim: 1.5,
    build(s) {
      const c = 0x3b4a9c, star1 = pulse(0xffd873);
      s.cloth(28, 4, (u, v) => { const a = u * Math.PI * 2, r = 0.24 + v * 0.24; return [Math.sin(a) * r, 1.505 + Math.sin(a * 3 + 0.6) * 0.02 * v + v * 0.035 * Math.cos(a), Math.cos(a) * r]; }, c, { closed: true, back: darker(c, 0.25) });
      s.tube([[0, 1.5, 0], [0, 1.64, 0], [0.01, 1.79, -0.015], [0.03, 1.94, -0.06], [0.065, 2.05, -0.15], [0.07, 2.08, -0.26]], [0.285, 0.232, 0.172, 0.112, 0.06, 0.016], c, { seg: 18, smooth: 14, caps: 'none', shade: [0.88, 1.08] });
      s.lathe(0, 0, 0, [[0.28, 1.51], [0.293, 1.513], [0.272, 1.57], [0.258, 1.572]], metal(C.gold, 0.6), { seg: 24 });
      if (s.mid) for (const [a, y, r, k] of [[0.1, 1.68, 0.234, 0.05], [-0.95, 1.76, 0.203, 0.036], [1.1, 1.63, 0.253, 0.04], [2.2, 1.72, 0.22, 0.048], [-2.3, 1.64, 0.25, 0.042], [0.55, 1.83, 0.165, 0.03]] as const) s.at(Math.sin(a) * r, y, Math.cos(a) * r, () => star(s, 0, 0, 0, k, star1), { ry: a, rx: -0.38, rz: a });
    },
  },
  'jester-hat': {
    rim: 1.46,
    build(s) {
      const cs = [0x7d3fb0, C.yellow, 0xd23f6b];
      for (let i = 0; i < 6; i++) s.cloth(5, 5, (u, v) => { const p = headPoint(((i + u) / 6) * Math.PI * 2, 0.02 + v * 1.25, 1.14); return p; }, cs[i % 3], { centre: [0, 1.36, 0] });
      const tail = (pts: V3[], c: number) => { s.tube(pts, [0.17, 0.125, 0.085, 0.022], c, { seg: 12, smooth: 12, shade: [0.9, 1.05] }); s.ball(...pts[3], 0.042, metal(C.gold), { seg: 10 }); };
      tail([[0.1, 1.58, 0], [0.24, 1.76, 0], [0.42, 1.74, 0.02], [0.49, 1.56, 0.03]], cs[0]);
      tail([[-0.1, 1.58, 0], [-0.24, 1.76, 0], [-0.42, 1.74, 0.02], [-0.49, 1.56, 0.03]], cs[2]);
      tail([[0, 1.6, -0.06], [0, 1.82, -0.12], [0, 1.84, -0.32], [0, 1.66, -0.42]], cs[1]);
      const n = 9;
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; s.at(Math.sin(a) * 0.29, 1.475, Math.cos(a) * 0.275, () => { s.slab(0, 0, 0, [[-0.1, 0.035], [0.1, 0.035], [0, -0.07]], 0.02, cs[(i + 1) % 3], { bevel: 0.006 }); if (s.fine) s.ball(0, -0.075, 0.004, 0.016, metal(C.gold), { seg: 7 }); }, { ry: a, rx: -0.25 }); }
    },
  },
  'golden-halo': {
    rim: null,
    build(s) {
      const ring = Array.from({ length: 28 }, (_, i): V3 => { const a = (i / 28) * Math.PI * 2; return [Math.sin(a) * 0.21, 1.96, Math.cos(a) * 0.21]; });
      s.moving(Motion.bob, [0, 1.96, 0], () => tilted(s, 1.96, 0.14, () => {
        s.tube(ring, 0.03, pulse(0xffd35c), { closed: true, seg: 10 });
        const n = s.mid ? 14 : 7;
        for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, l = i % 2 ? 0.075 : 0.125; s.at(Math.sin(a) * 0.25, 1.96, Math.cos(a) * 0.25, () => s.cyl(0, 0, 0, 0.013, 0.001, l, pulse(0xffe9a8), { seg: 6 }), { ry: a, rx: Math.PI / 2 }); }
      }));
    },
  },
  'crown-of-the-deep': {
    rim: 1.5,
    build(s) {
      const sea = metal(0x2f8f93, 0.5), foam = pulse(0x5ff0e0), coral = 0xff8a73;
      shell(s, darker(0x2f8f93, 0.35), 1.15, 1.2, 1.25, 1.1, 0.0);
      s.lathe(0, 0, 0, [[0.27, 1.485], [0.294, 1.495], [0.286, 1.56], [0.265, 1.565]], sea, { seg: 24, flat: 0.95 });
      // Coral branches, taller towards the front.
      const n = 9;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, h = 0.17 + 0.13 * (Math.cos(a) * 0.5 + 0.5) ** 2;
        s.at(Math.sin(a) * 0.278, 1.54, Math.cos(a) * 0.264, () => {
          s.tube([[0, 0, 0], [0.012, h * 0.5, 0.012], [-0.008, h, 0.03]], [0.032, 0.024, 0.012], coral, { seg: 7, smooth: 6, shade: [0.85, 1.1] });
          if (s.mid) for (const [k, y, l] of [[1, 0.35, 0.09], [-1, 0.55, 0.075]] as const) s.tube([[0.006, h * y, 0.01], [k * l * 0.7, h * y + l * 0.45, 0.015], [k * l * 0.8, h * y + l, 0.02]], [0.019, 0.015, 0.009], coral, { seg: 6, smooth: 5 });
          s.ball(-0.008, h + 0.012, 0.032, 0.021, foam, { seg: 8 });
        }, { ry: a, rx: 0.16 });
      }
      // The big pearl in its shell.
      s.at(0, 1.56, 0.3, () => { if (s.mid) for (let i = -3; i <= 3; i++) s.at(0, -0.045, -0.005, () => s.ball(0, 0.07, 0, [0.017, 0.062, 0.014], C.cream, { seg: 7 }), { rz: i * 0.34 }); s.ball(0, 0.0, 0.02, 0.038, foam, { seg: 12 }); }, { rx: -0.1 });
    },
  },
  'beast-skull': {
    rim: 1.3,
    build(s) {
      const bone = 0xe9dfc6, dark = 0x3a2c33, eye = pulse(0xff5a36);
      shell(s, bone, 1.0, 1.7, 2.0, 1.17, 0.035);
      // Snout over the forehead, with teeth.
      s.ball(0, 1.545, 0.27, [0.17, 0.085, 0.17], bone, { seg: 14, pow: 2.5, shade: [0.8, 1.04] });
      s.ball(0, 1.575, 0.4, [0.095, 0.052, 0.075], lighter(bone, 0.2), { seg: 11 });
      s.both(() => {
        s.ball(0.135, 1.63, 0.225, [0.062, 0.05, 0.045], dark, { seg: 10 });
        s.ball(0.146, 1.632, 0.262, 0.03, eye, { seg: 8 });
        s.ball(0.034, 1.592, 0.462, [0.015, 0.02, 0.014], dark, { seg: 7 });
        const t = s.fine ? [0.03, 0.085, 0.13, 0.155] : [0.05, 0.14];
        t.forEach((x, i) => s.at(x, 1.5, 0.27 + Math.sqrt(1 - (x / 0.18) ** 2) * 0.165, () => s.cyl(0, 0, 0, 0.018, 0.001, i === 1 ? 0.085 : 0.055, C.white, { seg: 7 }), { rx: Math.PI }));
        if (s.mid) s.tube([[0.2, 1.66, 0.13], [0.24, 1.72, 0.1]], [0.036, 0.004], bone, { seg: 7 });
      });
      horns(s, [[0.21, 1.6, -0.02], [0.36, 1.68, -0.08], [0.48, 1.62, 0.02], [0.53, 1.66, 0.18], [0.48, 1.78, 0.27]], 0.066, 0x6b4a44);
      if (s.mid) for (let i = 0; i < 4; i++) { const p = headPoint(Math.PI, 0.1 + i * 0.42, 1.18); s.at(0, p[1] + 0.02, p[2], () => s.cyl(0, 0, 0, 0.036, 0.002, 0.11 - i * 0.012, bone, { seg: 7 }), { rx: -0.1 - i * 0.42 }); }
    },
  },
} satisfies Record<string, HatShape>;

