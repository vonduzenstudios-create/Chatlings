import { CatmullRomCurve3, Vector3 } from 'three';
import { C, darker, lighter, metal, mix, pulse, type Paint } from '../kit/paint';
import { Motion, type Sculpt, type V3 } from '../kit/sculpt';
import { trunk } from './cloth';
import { gem, star } from './hatKit';
import { onChest } from './topKit';
import { B } from './rig';

/** Things worn on the back. The cloth of a shirt ends at about z = -0.15 between the shoulders. */
export const onBack = (s: Sculpt, fn: () => void) => s.bone(B.back, fn);

/** Straps over both shoulders. */
export function straps(s: Sculpt, paint: Paint, low = 0.7) {
  s.bone(trunk, () => s.both(() => s.tube([[0.08, 1.0, -0.15], [0.112, 1.055, -0.05], [0.118, 1.045, 0.05], onChest(0.118, 0.94, 0.012), onChest(0.128, 0.82, 0.014), [0.168, low, 0.03], [0.13, low, -0.12]], 0.0165, paint, { seg: 6, smooth: 16, flat: 0.6 })));
}
/** One strap from the left shoulder to the right hip. */
export function sash(s: Sculpt, paint: Paint, w = 0.017, low = 0.63) {
  s.bone(trunk, () => s.tube([[0.1, 1.05, -0.06], [0.115, 1.052, 0.03], onChest(0.09, 0.95, 0.014), onChest(0, 0.82, 0.016), onChest(-0.1, 0.7, 0.016), [-0.186 - (0.63 - low) * 0.4, low, 0.02], [-0.12, 0.68, -0.135], [0, 0.84, -0.155], [0.08, 0.98, -0.155]], w, paint, { seg: 6, smooth: 26, flat: 0.6, closed: true }));
}

/** Cloth from the shoulders down the back. f gives extra shape: how far out each point lies. */
function cape(s: Sculpt, to: number, wide: number, paint: Paint, back: Paint, o: { folds?: number; nu?: number } = {}) {
  const folds = o.folds ?? 0.022;
  s.moving(Motion.flag, [0, 1.02, -0.12], () => s.bone((_x, y) => [B.chest, B.back, Math.min(1, Math.max(0, (1.02 - y) / 0.12))], () =>
    s.cloth(o.nu ?? 22, 9, (u, v) => {
      const a = (u * 2 - 1) * (1.45 - v * 0.42), r = 0.175 + v ** 0.7 * (wide - 0.175);
      const y = 1.055 - v * (1.055 - to) - (1 - Math.cos(a)) * 0.02 * (1 - v);
      return [Math.sin(a) * r, y, -Math.cos(a) * r * 0.82 - 0.005 - v * 0.055 + Math.sin(u * Math.PI * 7) * folds * v];
    }, paint, { back, shade: [0.82, 1.03] })));
}

/** One wing drawn on the wearer's left. `both` gives the other. */
function wings(s: Sculpt, fn: () => void, out = 0.045) {
  onBack(s, () => s.both(() => s.moving(Motion.flap, [out, 1, -0.17], fn)));
}

export const BACKS = {
  satchel: (s) => {
    const c = 0x9a6238;
    sash(s, darker(c, 0.2), 0.017, 0.555);
    s.bone(B.hips, () => s.at(-0.232, 0.5, -0.01, () => {
      s.box(0, -0.07, 0, 0.075, 0.15, 0.21, c, { bevel: 0.018 });
      s.box(-0.012, 0.0, 0, 0.075, 0.088, 0.218, lighter(c, 0.12), { bevel: 0.016 });
      if (s.mid) s.box(-0.052, 0.0, 0, 0.012, 0.036, 0.03, metal(C.brass), { bevel: 0.004 });
    }, { rz: 0.12 }));
  },
  backpack: (s) => {
    const c = 0x3f7a6a, d = 0xc98a4a;
    straps(s, d);
    onBack(s, () => {
      s.box(0, 0.64, -0.245, 0.27, 0.34, 0.17, c, { bevel: 0.045, taper: [0.9, 0.86] });
      s.box(0, 0.665, -0.345, 0.18, 0.135, 0.06, lighter(c, 0.12), { bevel: 0.022 });
      s.box(0, 0.895, -0.25, 0.265, 0.09, 0.19, darker(c, 0.15), { bevel: 0.035 });
      // Rolled blanket.
      s.at(0, 1.035, -0.245, () => { s.cyl(0, -0.17, 0, 0.062, 0.062, 0.34, C.coral, { seg: 14, bevel: 0.016 }); if (s.mid) for (const y of [-0.105, 0.08]) s.cyl(0, y, 0, 0.066, 0.066, 0.026, d, { seg: 14, bevel: 0.004 }); }, { rz: Math.PI / 2 });
      if (s.mid) for (const x of [-0.06, 0.06]) { s.box(x, 0.71, -0.375, 0.022, 0.19, 0.014, d, { bevel: 0.004, lean: [0, 0.03] }); s.box(x, 0.79, -0.37, 0.032, 0.03, 0.014, metal(C.brass), { bevel: 0.004 }); }
      if (s.mid) s.at(0.155, 0.7, -0.25, () => { s.cyl(0, 0, 0, 0.036, 0.036, 0.13, metal(C.steel), { seg: 11 }); s.cyl(0, 0.13, 0, 0.02, 0.018, 0.028, C.red, { seg: 9 }); });
    });
  },
  'beach-towel': (s) => {
    const cs = [0xff7a59, C.white, 0x37a3b5, C.white];
    // A towel worn as a cape, knotted at the neck.
    for (let i = 0; i < 8; i++) s.moving(Motion.flag, [0, 1.02, -0.12], () => s.bone((_x, y) => [B.chest, B.back, Math.min(1, Math.max(0, (1.02 - y) / 0.12))], () => s.cloth(12, 2, (u, vv) => {
      const v = (i + vv) / 8, a = (u * 2 - 1) * (1.5 - v * 0.6), r = 0.178 + v ** 0.7 * 0.065;
      return [Math.sin(a) * r, 1.055 - v * 0.46, -Math.cos(a) * r * 0.82 - 0.008 - v * 0.04 + Math.sin(u * 16) * 0.01 * v];
    }, cs[i % 4], {})));
    s.bone(B.chest, () => { s.both(() => s.tube([[0.165, 1.03, 0.02], [0.1, 1.02, 0.12], [0.018, 0.985, 0.158]], [0.03, 0.026, 0.018], cs[0], { seg: 7, smooth: 7, flat: 0.55 })); s.ball(0, 0.985, 0.164, [0.03, 0.026, 0.02], cs[0], { seg: 9 }); if (s.mid) s.both(() => s.cloth(2, 2, (u, v) => [0.012 + v * 0.045 + (u - 0.5) * 0.02, 0.98 - v * 0.07 - (u - 0.5) * 0.03, 0.17], cs[0])); });
  },
  quiver: (s) => {
    const c = 0x7a4a2c;
    sash(s, darker(c, 0.25));
    onBack(s, () => s.at(-0.02, 0.83, -0.225, () => {
      s.cyl(0, -0.24, 0, 0.052, 0.07, 0.42, c, { seg: 13, bevel: 0.012 });
      if (s.mid) for (const y of [-0.2, 0.1]) s.cyl(0, y, 0, 0.066 + (y > 0 ? 0.008 : -0.004), 0.068 + (y > 0 ? 0.008 : -0.004), 0.04, metal(C.brass, 0.5), { seg: 13, bevel: 0.006 });
      const n = s.mid ? 5 : 3;
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, x = Math.sin(a) * 0.032, z = Math.cos(a) * 0.032, h = 0.31 + (i % 2) * 0.035; s.tube([[x, 0.15, z], [x * 1.3, h, z * 1.3]], 0.0065, C.woodLight, { seg: 5 }); for (const t of [0, 1]) s.at(x * 1.26, h - 0.05, z * 1.26, () => s.slab(0, 0, 0, [[-0.026, -0.03], [0, -0.045], [0.026, -0.03], [0.026, 0.035], [0, 0.02], [-0.026, 0.035]], 0.006, [C.red, C.white, C.yellow][i % 3], { bevel: 0.001 }), { ry: a + (t * Math.PI) / 2 }); }
    }, { rz: 0.42 }));
  },
  'fishing-creel': (s) => {
    const c = 0xc99a5b;
    sash(s, 0x6b4a30);
    onBack(s, () => {
      s.ball(0, 0.75, -0.235, [0.155, 0.125, 0.09], c, { seg: 16, pow: 3.2, shade: [0.8, 1.04] });
      s.ball(0, 0.862, -0.235, [0.165, 0.032, 0.1], darker(c, 0.18), { seg: 16, pow: 3 });
      if (s.fine) { for (const y of [0.67, 0.71, 0.75, 0.79, 0.83]) s.tube(Array.from({ length: 11 }, (_, i): V3 => { const t = -1 + i * 0.2, x = t * 0.15; return [x, y, -0.235 - 0.092 * (1 - Math.abs(t) ** 3.2 * 0.98) ** (1 / 3.2)]; }), 0.0065, darker(c, 0.14), { seg: 4, smooth: 12 }); }
      if (s.mid) s.box(0, 0.8, -0.335, 0.03, 0.075, 0.014, 0x6b4a30, { bevel: 0.005 });
      // A tail that did not quite fit.
      s.at(0.07, 0.88, -0.23, () => { s.tube([[0, -0.04, 0], [0, 0.06, 0]], [0.04, 0.018], 0x6f9fc4, { seg: 9, flat: 0.55 }); s.slab(0, 0.06, 0, [[-0.012, 0], [-0.055, 0.075], [0, 0.05], [0.055, 0.075], [0.012, 0]], 0.014, 0x4d7fa8, { bevel: 0.004 }); }, { rz: -0.3 });
    });
  },
  'red-cape': (s) => {
    cape(s, 0.24, 0.27, 0xc93636, 0x8c2230);
    s.bone(B.chest, () => { s.lathe(0, 0, 0, [[0.15, 1.02], [0.158, 1.045], [0.125, 1.078], [0.1, 1.07]], 0xc93636, { seg: 18, flat: 0.86, smooth: true }); s.both(() => s.ball(0.075, 1.02, 0.128, [0.022, 0.022, 0.012], metal(C.gold), { seg: 10 })); if (s.mid) s.tube([[0.075, 1.02, 0.136], [0, 0.995, 0.15], [-0.075, 1.02, 0.136]], 0.007, metal(C.gold), { seg: 5, smooth: 8 }); });
  },
  'turtle-shell': (s) => {
    const c = 0x5f8f4a, rim = 0xe3c98c;
    straps(s, 0x8a6238, 0.72);
    onBack(s, () => s.at(0, 0.8, -0.165, () => {
      s.ball(0, 0, 0, [0.225, 0.275, 0.05], rim, { seg: 22 });
      s.ball(0, 0, -0.01, [0.2, 0.25, 0.135], c, { seg: 20, shade: [0.8, 1.06] });
      if (s.mid) {
        const plate = (x: number, y: number, r: number) => { const k = Math.sqrt(Math.max(0, 1 - (x / 0.2) ** 2 - (y / 0.25) ** 2)); s.at(x, y, -0.012 - 0.135 * k, () => s.blob(0, 0, 0, [r, r * 1.05, 0.02], darker(c, 0.22), { lumps: 0, detail: 1 }), { ry: -x * 3.6, rx: -y * 2.6 }); };
        plate(0, 0, 0.066); plate(0, 0.128, 0.05); plate(0, -0.128, 0.05);
        for (const k of [-1, 1]) { plate(k * 0.108, 0.066, 0.046); plate(k * 0.108, -0.066, 0.046); }
      }
    }));
  },
  guitar: (s) => {
    const c = 0xd98b3f;
    sash(s, C.ink, 0.013);
    onBack(s, () => s.at(0.02, 0.78, -0.21, () => {
      const body: [number, number][] = Array.from({ length: 26 }, (_, i) => { const a = (i / 26) * Math.PI * 2, y = Math.cos(a), r = 0.135 + (y < 0 ? 0.028 : 0) - 0.034 * Math.exp(-((y - 0.12) ** 2) / 0.05); return [Math.sin(a) * r, y * 0.19 - 0.04]; });
      s.slab(0, 0, 0, body, 0.075, darker(c, 0.3), { bevel: 0.012, smooth: true });
      s.slab(0, 0, -0.036, body.map(([x, y]) => [x * 0.94, (y + 0.04) * 0.94 - 0.04]), 0.014, c, { bevel: 0.003, smooth: true });
      s.box(0, 0.1, -0.03, 0.042, 0.42, 0.026, 0x5a3a26, { bevel: 0.007 });
      s.box(0, 0.51, -0.026, 0.066, 0.1, 0.026, 0x3a2620, { bevel: 0.009, taper: [1.2, 1] });
      s.at(0, 0.0, -0.045, () => s.cyl(0, 0, 0, 0.042, 0.042, 0.004, C.ink, { seg: 16, bevel: 0.001 }), { rx: -Math.PI / 2 });
      if (s.mid) { s.box(0, -0.14, -0.046, 0.085, 0.018, 0.016, 0x3a2620, { bevel: 0.004 }); for (const k of [-1, 1]) for (let i = 0; i < 3; i++) s.ball(k * 0.045, 0.53 + i * 0.028, -0.026, 0.0095, metal(C.steel), { seg: 6 }); }
      if (s.fine) for (let i = -1.5; i <= 1.5; i++) s.tube([[i * 0.009, -0.13, -0.056], [i * 0.008, 0.52, -0.046]], 0.0016, metal(C.steel), { seg: 3 });
    }, { rz: 0.62 }));
  },
  parrot: (s) => {
    const c = 0xd9372f;
    // Sits on the left shoulder.
    s.bone(B.chest, () => s.at(0.215, 1.05, -0.02, () => {
      s.tube([[0, 0.05, 0], [0, 0.12, 0.01], [0, 0.21, 0.022]], [0.056, 0.064, 0.05], c, { seg: 11, smooth: 6 });
      s.ball(0, 0.245, 0.032, [0.052, 0.05, 0.052], c, { seg: 11 });
      s.tube([[0, 0.25, 0.075], [0, 0.243, 0.108], [0, 0.215, 0.115]], [0.024, 0.017, 0.003], 0x2f3340, { seg: 8, smooth: 5 });
      s.tube([[0, 0.05, -0.02], [0, -0.05, -0.075], [0, -0.17, -0.11]], [0.034, 0.026, 0.012], C.blue, { seg: 7, smooth: 5, flat: 0.45 });
      s.both(() => {
        s.ball(0.034, 0.256, 0.05, [0.024, 0.026, 0.022], C.white, { seg: 9 });
        s.ball(0.051, 0.258, 0.056, [0.008, 0.012, 0.011], C.ink, { seg: 7 });
        s.at(0.055, 0.12, -0.012, () => { s.ball(0, 0.02, 0, [0.018, 0.062, 0.05], C.yellow, { seg: 9 }); s.ball(0.004, -0.018, -0.018, [0.017, 0.07, 0.042], C.blue, { seg: 9 }); }, { rx: 0.35 });
        if (s.mid) s.tube([[0.022, 0.05, 0.01], [0.022, 0.0, 0.026]], 0.0085, C.steelDark, { seg: 5 });
      });
    }, { ry: 0.25 }));
  },
  jetpack: (s) => {
    const c = metal(0xd8dde4, 0.8), r = { c: C.red, shine: 0.3 };
    straps(s, 0x3a3f4c);
    onBack(s, () => {
      s.box(0, 0.7, -0.19, 0.16, 0.3, 0.07, 0x4a5262, { bevel: 0.016 });
      s.both(() => {
        s.cyl(0.092, 0.68, -0.262, 0.074, 0.074, 0.3, c, { seg: 16, bevel: 0.012 });
        s.ball(0.092, 0.98, -0.262, [0.074, 0.1, 0.074], r, { seg: 15, to: 0.5 });
        s.cyl(0.092, 0.62, -0.262, 0.072, 0.044, 0.065, metal(C.steelDark, 0.7), { seg: 14 });
        s.cyl(0.092, 0.79, -0.262, 0.077, 0.077, 0.03, r, { seg: 16, bevel: 0.004 });
        s.tube([[0.092, 0.625, -0.262], [0.092, 0.54, -0.262], [0.092, 0.42, -0.262]], [0.05, 0.043, 0.004], pulse(0xff9a3c), { seg: 10, smooth: 6 });
        s.tube([[0.092, 0.63, -0.262], [0.092, 0.56, -0.262], [0.092, 0.5, -0.262]], [0.028, 0.026, 0.003], pulse(0xfff0b0), { seg: 8 });
        if (s.mid) s.at(0.168, 0.7, -0.262, () => s.slab(0, 0, 0, [[0, 0], [0.085, -0.05], [0.085, 0.02], [0, 0.17]], 0.016, r, { bevel: 0.005 }));
      });
      if (s.mid) { s.ball(0, 0.92, -0.235, 0.034, metal(C.gold), { seg: 11 }); s.ball(0, 0.92, -0.258, 0.022, pulse(0x5ff0a0), { seg: 9 }); }
    });
  },
  'butterfly-wings': (s) => {
    const c = pulse(0xff9a4d), edge = 0x33243f;
    const round = (o: [number, number][]) => new CatmullRomCurve3(o.map(([x, y]) => new Vector3(x, y)), true, 'centripetal').getPoints(s.fine ? 30 : 14).slice(1).map((p) => [p.x, p.y] as [number, number]);
    const wing = (o: [number, number][], paint: Paint, z: number, k: number, cx: number, cy: number) => s.slab(0, 0, z, round(o).map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]), 0.012, paint, { bevel: 0.003, smooth: true });
    const upper: [number, number][] = [[0.02, 0.0], [0.1, 0.16], [0.24, 0.36], [0.4, 0.44], [0.5, 0.4], [0.51, 0.27], [0.44, 0.1], [0.28, -0.02], [0.08, -0.05]];
    const lower: [number, number][] = [[0.02, -0.03], [0.2, -0.05], [0.36, -0.1], [0.42, -0.23], [0.36, -0.36], [0.25, -0.4], [0.15, -0.3], [0.06, -0.14]];
    onBack(s, () => s.tube([[0, 1.03, -0.175], [0, 0.72, -0.175]], [0.026, 0.018], edge, { seg: 8 }));
    wings(s, () => s.at(0.01, 0.93, -0.185, () => {
      wing(upper, edge, 0, 1, 0.28, 0.2); wing(lower, edge, 0, 1, 0.24, -0.2);
      for (const z of [-0.008, 0.008]) { wing(upper, c, z, 0.8, 0.27, 0.2); wing(lower, pulse(0xffc65a), z, 0.76, 0.24, -0.2); if (s.mid) { s.ball(0.4, 0.3, z * 1.4, [0.046, 0.054, 0.004], edge, { seg: 10 }); s.ball(0.4, 0.3, z * 1.7, [0.026, 0.032, 0.005], pulse(0x8fe3ff), { seg: 9 }); s.ball(0.29, -0.24, z * 1.4, [0.04, 0.04, 0.004], edge, { seg: 10 }); s.ball(0.29, -0.24, z * 1.7, [0.022, 0.022, 0.005], pulse(0x8fe3ff), { seg: 9 }); } }
    }, { ry: 0.35 }));
  },
  'dragon-wings': (s) => {
    const bone = 0x24523f, skinC = pulse(0x2fbf86), claw = C.cream;
    onBack(s, () => { s.ball(0, 0.96, -0.175, [0.075, 0.085, 0.04], { c: bone, shine: 0.3 }, { seg: 12 }); gem(s, 0, 0.96, -0.215, 0.034, pulse(0xffb347)); });
    wings(s, () => s.at(0.02, 0.98, -0.19, () => {
      const elbow: V3 = [0.24, 0.3, -0.04], wrist: V3 = [0.5, 0.42, 0];
      s.tube([[0, 0, 0], elbow, wrist], [0.036, 0.03, 0.022], { c: bone, shine: 0.3 }, { seg: 9 });
      const tips: V3[] = [[0.98, 0.3, 0.02], [0.92, -0.06, 0.03], [0.68, -0.3, 0.03], [0.34, -0.4, 0.02]];
      for (const t of tips) s.tube([wrist, [(wrist[0] + t[0]) / 2 + 0.05, (wrist[1] + t[1]) / 2 + 0.05, 0.0], t], [0.019, 0.013, 0.004], { c: bone, shine: 0.3 }, { seg: 7, smooth: 8 });
      // Skin stretched between the fingers, scalloped along the edge.
      const all: V3[] = [...tips, [0.03, -0.16, 0.0]];
      const mid = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
      for (let i = 0; i < all.length - 1; i++) {
        const root = i === 3 ? elbow : wrist;
        s.cloth(8, 5, (u, v) => { const e = mid(all[i], all[i + 1], u), pull = 1 - 0.2 * Math.sin(u * Math.PI), from = i === 3 ? mid(wrist, [0, 0, 0], u) : root, p = mid(from, e, v * pull); return [p[0], p[1], p[2] - 0.02 * Math.sin(v * Math.PI) * Math.sin(u * Math.PI)]; }, mix(0x2f8f6a, 0x1c5e4a, i / 5), { shade: [1.12, 0.8] });
        if (s.fine) s.tube([0.15, 0.45, 0.75].map((v) => mid(root, mid(all[i], all[i + 1], 0.5), v)), [0.005, 0.0045, 0.002], skinC, { seg: 4, smooth: 6 });
      }
      s.tube([wrist, [0.53, 0.5, 0.03], [0.5, 0.55, 0.06]], [0.02, 0.012, 0.002], claw, { seg: 7 });
    }, { ry: 0.3 }));
  },
  'starry-cape': (s) => {
    cape(s, 0.14, 0.31, 0x1b1d4d, 0x3a2f86, { folds: 0.028 });
    // Stars that hang in the cloth.
    s.moving(Motion.flag, [0, 1.02, -0.12], () => onBack(s, () => {
      const n = s.fine ? 22 : 9;
      for (let i = 0; i < n; i++) {
        const v = 0.12 + ((i * 0.618) % 1) * 0.82, u = 0.12 + ((i * 0.414) % 1) * 0.76, a = (u * 2 - 1) * (1.45 - v * 0.42), r = 0.192 + v ** 0.7 * 0.135;
        s.at(Math.sin(a) * r, 1.055 - v * 0.915, -Math.cos(a) * r * 0.82 - 0.02 - v * 0.06 + Math.sin(u * Math.PI * 7) * 0.028 * v, () => star(s, 0, 0, 0, i % 4 === 0 ? 0.04 : 0.022, pulse([0xfff0b8, 0xaad4ff, 0xffc4e6][i % 3]), 0.008), { ry: Math.PI - a, rz: i });
      }
    }));
    s.bone(B.chest, () => { s.lathe(0, 0, 0, [[0.152, 1.015], [0.166, 1.045], [0.135, 1.1], [0.11, 1.09]], 0x2a2c6e, { seg: 18, flat: 0.88, smooth: true }); s.at(0, 1.02, 0.158, () => star(s, 0, 0, 0, 0.042, pulse(0xffe08a), 0.02), { rx: -0.25 }); });
  },
} satisfies Record<string, (s: Sculpt) => void>;
