import { C, darker, lighter, metal } from '../kit/paint';
import type { Sculpt, V3 } from '../kit/sculpt';
import { sleeves, torso, trunk, skirtSkin } from './cloth';
import { B } from './rig';
import { armHoops, buttons, collar, frontZ, hoodDown, hoop, lapels, onChest, placket, skirt } from './topKit';
import { FANCY_TOPS } from './topsFancy';

export const TOPS = {
  'sailor-shirt': (s) => {
    const white = 0xf6f2e6, blue = 0x35619a;
    torso(s, white);
    if (s.mid) s.bone(trunk, () => { for (let i = 0; i < 5; i++) { const y = 0.6 + i * 0.075; const r = frontZ(y + 0.015) / 0.74 + 0.003; s.lathe(0, 0, 0, [[r - 0.01, y], [r, y + 0.003], [r, y + 0.03], [r - 0.01, y + 0.033]], blue, { seg: 18, flat: 0.74, smooth: true }); } });
    sleeves(s, white, { cuff: blue });
    // Square collar and a neckerchief.
    if (s.mid) s.bone(B.chest, () => {
      s.box(0, 0.9, -0.137, 0.27, 0.15, 0.02, blue, { bevel: 0.01, taper: [0.75, 1], lean: [0, 0.03] });
      s.both(() => s.tube([[0.105, 1.045, -0.05], [0.115, 1.03, 0.05], [0.055, 0.965, 0.128], [0.0, 0.91, 0.138]], [0.028, 0.03, 0.026, 0.012], blue, { seg: 7, smooth: 7, flat: 0.55 }));
      s.ball(0, 0.905, 0.145, [0.024, 0.02, 0.016], C.red, { seg: 8 });
      for (const k of [-1, 1]) s.at(k * 0.014, 0.9, 0.142, () => s.box(0, -0.075, 0, 0.034, 0.075, 0.01, C.red, { bevel: 0.004, taper: [0.5, 1] }), { rz: k * 0.25 });
    });
  },
  'puffy-vest': (s) => {
    const c = 0xe0523c;
    torso(s, 0xefe1c2);
    torso(s, darker(c, 0.25), { puff: 0.014, hem: 0.59 });
    sleeves(s, 0xefe1c2);
    s.bone(trunk, () => {
      const rows = s.mid ? 5 : 2;
      for (let i = 0; i < rows; i++) {
        const y = 0.6 + (i + 0.5) * (0.42 / rows), r = frontZ(y) / 0.74;
        s.lathe(0, y, 0, [[r, -0.21 / rows], [r + 0.036, -0.15 / rows], [r + 0.05, 0], [r + 0.036, 0.15 / rows], [r, 0.21 / rows]], c, { seg: 20, flat: 0.8, smooth: true, shade: [0.85, 1.05] });
      }
    });
    s.bone(B.chest, () => s.lathe(0, 0, 0, [[0.115, 1.02], [0.128, 1.05], [0.122, 1.095], [0.1, 1.1], [0.092, 1.04]], c, { seg: 16, flat: 0.92, smooth: true }));
    if (s.fine) s.bone(trunk, () => s.tube([0.6, 0.72, 0.86, 0.96, 1.03].map((y): V3 => [0, y, (frontZ(y) / 0.74 + 0.05) * 0.8]), 0.009, metal(C.steel), { seg: 5 }));
  },
  'long-coat': (s) => {
    const c = 0x2f3d66, brass = metal(C.gold);
    torso(s, c, { puff: 0.014 });
    s.bone(skirtSkin, () => s.lathe(0, 0, 0, [[0.19, 0.5], [0.24, 0.262], [0.252, 0.27], [0.228, 0.42], [0.206, 0.56], [0.19, 0.67]], c, { seg: 22, flat: 0.8, shade: [0.8, 1] }));
    sleeves(s, c, { r: 0.069, cuff: metal(C.gold, 0.4) });
    placket(s, 0.6, 1.02, 0.02, darker(c, 0.35), 0.016);
    collar(s, brass, 0.108, 0.055);
    for (const x of [-0.055, 0.055]) buttons(s, [0.68, 0.77, 0.86, 0.95], brass, x, 0.012, 0.015);
    if (s.mid) {
      s.bone(trunk, () => s.lathe(0, 0.655, 0, [[0.176, 0], [0.19, 0.004], [0.19, 0.036], [0.176, 0.04]], 0x5a3b2a, { seg: 20, flat: 0.76 }));
      for (const [b, x] of [[B.armL, 1], [B.armR, -1]] as const) s.bone(b, () => { s.ball(x * 0.215, 1.035, 0, [0.075, 0.022, 0.066], brass, { seg: 12 }); if (s.fine) for (let i = 0; i < 6; i++) s.box(x * (0.245 + 0.014 * Math.sin(i)), 0.985, -0.05 + i * 0.02, 0.013, 0.045, 0.013, brass, { bevel: 0.004 }); });
    }
  },
  'striped-tee': (s) => {
    const base = 0xf3eee0, c = 0xe0733f;
    torso(s, base);
    sleeves(s, base, { to: 0.79, cuff: c });
    if (s.mid) for (const y of [0.56, 0.66, 0.76, 0.86, 0.945]) hoop(s, y, y + 0.045, c);
    collar(s, c, 0.098, 0.03);
  },
  hoodie: (s) => {
    const c = 0x7a8ea3;
    torso(s, c, { puff: 0.014 });
    sleeves(s, c, { r: 0.07, puff: 0.008, cuff: darker(c, 0.18) });
    hoop(s, 0.525, 0.585, darker(c, 0.18), 0.012);
    hoodDown(s, darker(c, 0.06));
    if (!s.mid) return;
    // Front pocket and drawstrings.
    s.bone(trunk, () => s.cloth(8, 3, (u, v) => { const w = 0.1 - 0.045 * v; const q = onChest((u * 2 - 1) * w, 0.6 + v * 0.115, 0.018); return q; }, darker(c, 0.1), { centre: [0, 0.65, -0.2] }));
    s.bone(B.chest, () => s.both(() => { s.tube([[0.045, 1.0, 0.13], [0.046, 0.95, 0.156], [0.044, 0.88, 0.156]], 0.0065, C.white, { seg: 5, smooth: 5 }); s.ball(0.044, 0.873, 0.156, 0.0095, C.white, { seg: 6 }); }));
  },
  'flannel-shirt': (s) => {
    const c = 0xb23b36, d = 0x3a2a34, l = 0xe7b48c;
    torso(s, c);
    sleeves(s, c, { cuff: darker(c, 0.3) });
    if (s.mid) {
      for (const y of [0.57, 0.69, 0.81, 0.92]) { hoop(s, y, y + 0.03, d, 0.002); if (s.fine) hoop(s, y + 0.048, y + 0.056, l, 0.0025); }
      armHoops(s, [0.9, 0.82, 0.72, 0.665], 0.022, d, 0.064);
      s.bone(trunk, () => { for (const x of [-0.13, -0.065, 0.065, 0.13]) s.cloth(1, 8, (u, v) => onChest(x + (u - 0.5) * 0.022, 0.53 + v * 0.46, 0.006), d, { centre: [0, 0.75, -0.2] }); });
    }
    placket(s, 0.52, 1.02, 0.036, darker(c, 0.2), 0.004);
    buttons(s, [0.6, 0.7, 0.8, 0.9, 0.98], C.cream, 0, 0.006, 0.011);
    lapels(s, c, 0.955, 0.045);
  },
  dungarees: (s) => {
    const shirt = 0xf0d27c, den = 0x466a9b, stitch = 0xe7a34b;
    torso(s, shirt);
    sleeves(s, shirt, { to: 0.74, cuff: darker(shirt, 0.12) });
    // Denim up to the ribs, a bib in front and two straps.
    torso(s, den, { puff: 0.009, hem: 0.5 });
    s.bone(trunk, () => {
      s.lathe(0, 0, 0, [[0.18, 0.74], [0.197, 0.745], [0.21, 0.9], [0.201, 0.96], [0.1, 1.063], [0.08, 1.07]], shirt, { seg: 18, flat: 0.75, smooth: true });
      s.cloth(8, 5, (u, v) => { const y = 0.73 + v * 0.2; return onChest((u * 2 - 1) * (0.115 - v * 0.02), y, 0.036); }, den, { centre: [0, 0.8, -0.2] });
      s.both(() => s.tube([[0.085, 0.925, 0.165], [0.092, 1.0, 0.142], [0.1, 1.062, 0.05], [0.095, 1.065, -0.05], [0.075, 0.96, -0.157], [0.05, 0.8, -0.142]], 0.021, den, { seg: 6, smooth: 14, flat: 0.4 }));
      if (s.mid) s.both(() => s.ball(0.084, 0.915, 0.172, [0.016, 0.016, 0.008], metal(C.brass), { seg: 9 }));
      if (s.fine) { s.cloth(5, 2, (u, v) => onChest((u - 0.5) * 0.1, 0.78 + v * 0.075, 0.041), darker(den, 0.12), { centre: [0, 0.8, -0.2] }); s.tube([onChest(-0.05, 0.855, 0.041), onChest(0, 0.856, 0.042), onChest(0.05, 0.855, 0.041)], 0.003, stitch, { seg: 4 }); }
    });
  },
  'dojo-jacket': (s) => {
    const c = 0xf4f0e4;
    torso(s, c, { puff: 0.012, hem: 0.52 });
    sleeves(s, c, { r: 0.077, to: 0.69 });
    skirt(s, 0.43, 0.225, c, { puff: 0.008 });
    // Crossed front.
    s.bone(trunk, () => {
      if (s.mid) for (const k of [1, -1]) s.cloth(2, 8, (u, v) => { const y = 1.03 - v * 0.36, x = k * (0.085 - v * 0.15) + (u - 0.5) * 0.045; const q = y > 1 ? [x, y, 0.1 + (1.03 - y) * 1.1] as const : onChest(x, y); return [q[0], q[1], q[2] + (k > 0 ? 0.021 : 0.016)]; }, k > 0 ? 0xdcd6c6 : 0xe6e0d0, {});
      s.lathe(0, 0, 0, [[0.18, 0.632], [0.216, 0.636], [0.216, 0.682], [0.18, 0.686]], 0x2a2c38, { seg: 20, flat: 0.8 });
      if (s.mid) { s.ball(0.01, 0.658, 0.172, [0.036, 0.026, 0.022], 0x2a2c38, { seg: 9 }); for (const k of [-1, 1]) s.at(0.01 + k * 0.02, 0.65, 0.172, () => s.box(0, -0.14, 0, 0.03, 0.14, 0.012, 0x2a2c38, { bevel: 0.004 }), { rz: k * 0.3, rx: -0.12 }); }
    });
  },
  'work-apron': (s) => {
    const shirt = 0x8fa7b5, c = 0x7a4f34;
    torso(s, shirt);
    sleeves(s, shirt, { to: 0.76, cuff: lighter(shirt, 0.25) });
    collar(s, lighter(shirt, 0.15), 0.1, 0.035);
    s.bone(trunk, () => s.cloth(8, 6, (u, v) => { const y = 0.62 + v * 0.35; return onChest((u * 2 - 1) * (0.14 - v * 0.05), y, 0.012); }, c, { centre: [0, 0.8, -0.2] }));
    // The lower half wraps round the front.
    s.bone(skirtSkin, () => s.cloth(12, 4, (u, v) => { const a = (u * 2 - 1) * 1.35, r = 0.2 + v * 0.03; return [Math.sin(a) * r, 0.68 - v * 0.38, Math.cos(a) * r * 0.8 + 0.004]; }, c));
    hoop(s, 0.655, 0.69, darker(c, 0.35), 0.022);
    if (s.mid) {
      s.bone(B.chest, () => s.both(() => s.tube([[0.085, 0.965, 0.148], [0.1, 1.045, 0.075], [0.075, 1.07, -0.05]], 0.012, darker(c, 0.35), { seg: 5, smooth: 7 })));
      s.bone(skirtSkin, () => { s.cloth(6, 1, (u, v) => { const a = (u * 2 - 1) * 0.55; return [Math.sin(a) * 0.226, 0.56 - v * 0.12, Math.cos(a) * 0.226 * 0.8 + 0.008]; }, darker(c, 0.18)); s.box(0.05, 0.5, 0.19, 0.018, 0.12, 0.014, C.woodLight, { bevel: 0.004 }); s.box(0.075, 0.51, 0.186, 0.016, 0.1, 0.012, metal(C.steel), { bevel: 0.004 }); });
    }
  },
  'knit-sweater': (s) => {
    const c = 0x2f7d6b, w = 0xf1ead6;
    torso(s, c, { puff: 0.015 });
    sleeves(s, c, { r: 0.071, puff: 0.007, cuff: darker(c, 0.2) });
    hoop(s, 0.525, 0.58, darker(c, 0.2), 0.013);
    if (s.mid) {
      hoop(s, 0.83, 0.925, w, 0.018);
      hoop(s, 0.795, 0.808, w, 0.018); hoop(s, 0.945, 0.957, w, 0.018);
      if (s.fine) s.bone(trunk, () => { const n = 18; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, r = 0.207; s.at(Math.sin(a) * r, 0.878, Math.cos(a) * r * 0.74, () => s.slab(0, 0, 0, [[-0.026, 0], [0, 0.034], [0.026, 0], [0, -0.034]], 0.008, i % 2 ? C.red : c, { bevel: 0.002 }), { ry: Math.atan2(Math.sin(a), Math.cos(a) / 0.74) }); } });
    }
    s.bone(B.chest, () => s.lathe(0, 0, 0, [[0.115, 1.02], [0.12, 1.045], [0.11, 1.085], [0.09, 1.085], [0.088, 1.04]], darker(c, 0.12), { seg: 16, flat: 0.9, smooth: true }));
  },
  'holiday-shirt': (s) => {
    const c = 0x1f9aa0;
    torso(s, c, { puff: 0.006, hem: 0.5 });
    sleeves(s, c, { r: 0.075, to: 0.8, bare: undefined });
    placket(s, 0.51, 0.95, 0.03, darker(c, 0.18), 0.012);
    lapels(s, lighter(c, 0.12), 0.9, 0.06);
    buttons(s, [0.6, 0.72, 0.84], C.cream, 0, 0.012, 0.011);
    if (s.mid) s.bone(trunk, () => {
      const spots: [number, number, number][] = [[0.09, 0.62, 0], [-0.1, 0.7, 1], [0.11, 0.8, 2], [-0.085, 0.885, 0], [-0.13, 0.57, 2], [0.12, 0.935, 1]];
      const cs = [C.coral, C.yellow, C.pink];
      const put = (x: number, y: number, z: number, ry: number, i: number) => s.at(x, y, z, () => { if (s.fine) { for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; s.ball(Math.sin(a) * 0.02, Math.cos(a) * 0.02, 0, [0.0155, 0.0155, 0.006], cs[i], { seg: 7 }); } s.ball(0, 0, 0.004, 0.009, C.white, { seg: 6 }); } else s.ball(0, 0, 0, [0.03, 0.03, 0.007], cs[i], { seg: 6 }); }, { ry });
      for (const [x, y, i] of spots) { const q = onChest(x, y, 0.004); put(q[0], q[1], q[2], x * 6, i); put(q[0], y + 0.03, -q[2] - 0.004, Math.PI - x * 6, (i + 1) % 3); }
    });
  },
  ...FANCY_TOPS,
} satisfies Record<string, (s: Sculpt) => void>;
