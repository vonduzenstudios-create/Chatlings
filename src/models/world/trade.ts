import { accent, C, darker, metal, primary, secondary } from '../kit/paint';
import type { Sculpt } from '../kit/sculpt';
import { barrel } from './houses';
import { awning, lantern } from './parts';

/** The trade post, and the traders' sheds in the lands that packs go to. */

/** A deck on posts that go down through the water. People walk at its top, 2.2 m up. */
export function quay(s: Sculpt) {
  const w = 22, d = 11, top = 2.2;
  for (let x = -10.6; x <= 10.7; x += 5.3) for (const z of [-4.9, -1.2, 2, 5.2]) {
    const edge = Math.abs(x) > 10 || z > 5;
    s.cyl(x, 0, z, 0.21, 0.19, edge && z > 0 ? top + 0.4 : top - 0.1, C.woodDark, { seg: 8, shade: [0.6, 1.05] });
    if (s.mid && edge && z > 0) { s.cyl(x, top + 0.38, z, 0.23, 0.13, 0.09, C.white, { seg: 8 }); s.cyl(x, top + 0.12, z, 0.22, 0.22, 0.1, 0xd8c08c, { seg: 8 }); }
  }
  for (const z of [-4.9, -1.2, 2, 5.2]) s.box(0, top - 0.4, z, w - 0.2, 0.28, 0.26, C.woodDark, { bevel: 0.04 });
  const colours = [C.wood, 0xb27c48, 0x9f6b3c, 0xb98452];
  if (s.mid) {
    const n = s.fine ? 48 : 24, pw = w / n;
    for (let i = 0; i < n; i++) s.box(-w / 2 + pw * (i + 0.5), top - 0.12, 0, pw * 0.92, 0.12, d - ((i * 7) % 5) * 0.03, colours[(i * 5) % 4], { bevel: 0.02 });
  } else s.box(0, top - 0.12, 0, w, 0.12, d, C.wood);
  // Rope along the water, with a gap for boats at the back.
  if (s.fine) for (const [x0, z0, x1, z1] of [[-10.6, -1.2, -10.6, 2], [-10.6, 2, -10.6, 5.2], [10.6, -1.2, 10.6, 2], [10.6, 2, 10.6, 5.2], [-10.6, 5.2, -5.3, 5.2], [5.3, 5.2, 10.6, 5.2]])
    s.tube([[x0, top + 0.33, z0], [(x0 + x1) / 2, top + 0.1, (z0 + z1) / 2], [x1, top + 0.33, z1]], 0.035, 0xd8c08c, { seg: 5, smooth: 8 });
}

/** The trader's shed: a counter under a striped awning, a big pair of scales, and goods up to the roof behind them. */
export function tradeShed(s: Sculpt) {
  const w = 8, d = 3, wall = 2.6, post = w / 2 - 0.12;
  s.box(0, 0, -0.4, w + 0.2, 0.12, d + 0.3, C.woodDark, { bevel: 0.03 });
  s.box(0, 0.1, -0.4 - d / 2 + 0.1, w, wall + 0.55, 0.16, primary(), { bevel: 0.03, shade: [0.82, 1] });
  for (const k of [-1, 1]) s.box(k * post, 0.1, -0.4, 0.16, wall + 0.1, d, primary(0.94), { bevel: 0.03, shade: [0.82, 1] });
  for (const x of [-post, 0, post]) s.box(x, 0.1, 1.05, 0.2, wall + 0.05, 0.2, C.woodDark, { bevel: 0.03 });
  // Roof, higher at the back.
  s.at(0, wall + 0.35, -0.42, () => {
    s.box(0, 0, 0, w + 0.7, 0.14, d + 0.9, secondary(), { bevel: 0.04 });
    if (s.mid) for (let i = 0; i < 6; i++) s.box(0, 0.1, -1.6 + i * 0.64, w + 0.76, 0.09, 0.56, secondary(i % 2 ? 0.92 : 1), { bevel: 0.03, taper: [1, 0.8] });
  }, { rx: 0.13 });
  awning(s, 0, wall - 0.02, 1.1, w + 0.2, 1.05, accent(), C.white);
  // The counter, and what lies on it.
  s.box(0, 0.1, 0.92, w - 0.5, 0.86, 0.7, C.wood, { bevel: 0.04, shade: [0.8, 1] });
  if (s.fine) for (let i = 0; i < 14; i++) s.box(-3.48 + i * 0.536, 0.16, 1.28, 0.46, 0.74, 0.04, i % 2 ? C.wood : C.woodLight, { bevel: 0.015 });
  s.box(0, 0.96, 0.92, w - 0.3, 0.09, 0.86, C.woodLight, { bevel: 0.025 });
  const brass = metal(C.brass);
  s.at(1.6, 1.05, 0.9, () => {
    s.cyl(0, 0, 0, 0.17, 0.12, 0.06, brass, { seg: 12 });
    s.cyl(0, 0.05, 0, 0.03, 0.025, 0.75, brass, { seg: 8 });
    s.at(0, 0.78, 0, () => {
      s.box(0, -0.02, 0, 0.9, 0.04, 0.05, brass, { bevel: 0.01 });
      for (const k of [-1, 1]) { if (s.mid) for (const q of [-0.12, 0.12]) s.tube([[k * 0.42, 0, 0], [k * 0.42 + q, -0.34, 0]], 0.008, brass, { seg: 4 }); s.lathe(k * 0.42, -0.4, 0, [[0, 0], [0.1, 0.01], [0.17, 0.07], [0.15, 0.07], [0, 0.03]], brass, { seg: 12 }); }
      s.ball(-0.42, -0.31, 0, 0.09, C.copper, { seg: 8 });
    }, { rz: 0.12 });
  });
  if (s.mid) {
    for (let i = 0; i < 5; i++) s.cyl(0.35 + (i % 3) * 0.13, 1.05 + (i > 2 ? 0.03 : 0), 0.95 + (i % 2) * 0.1, 0.055, 0.055, 0.03 + (i % 3) * 0.03, metal(C.gold), { seg: 10, bevel: 0.006 });
    s.box(-0.5, 1.05, 0.95, 0.42, 0.05, 0.32, 0x8c2230, { bevel: 0.012 }); s.box(-0.5, 1.09, 0.95, 0.38, 0.03, 0.28, C.white, { bevel: 0.006 });
    s.lathe(-1.5, 1.05, 0.9, [[0, 0], [0.12, 0], [0.18, 0.13], [0.14, 0.28], [0.08, 0.32], [0.11, 0.38], [0.07, 0.38]], C.teal, { seg: 11 });
  }
  // Shelves of goods along the wall.
  for (const y of [0.1, 1.1, 1.95]) {
    if (y > 1) s.box(0, y - 0.06, -1.4, w - 0.3, 0.07, 0.75, C.woodDark, { bevel: 0.02 });
    if (s.mid) for (let i = 0; i < 9; i++) {
      const x = -3.45 + i * 0.86, k = (i * 5 + Math.round(y * 7)) % 4;
      if (k === 0) s.at(x, y, -1.35, () => barrel(s, 0, 0, 0, 0.75));
      else if (k === 1) s.box(x, y, -1.35, 0.6, 0.55, 0.55, C.woodLight, { bevel: 0.025, shade: [0.82, 1] });
      else if (k === 2) s.ball(x, y + 0.27, -1.35, [0.3, 0.29, 0.26], 0xc9a878, { seg: 10, pow: 2.6, shade: [0.78, 1.04] });
      else for (const [q, h] of [[-0.14, 0], [0.14, 0], [0, 0.22]]) s.at(x + q, y + 0.13 + h, -1.4, () => s.cyl(0, -0.3, 0, 0.13, 0.13, 0.6, [C.red, C.teal, C.yellow][(i + (h ? 1 : 0)) % 3], { seg: 9, bevel: 0.015 }), { rx: Math.PI / 2 });
    }
  }
  for (const x of [-2.6, 2.6]) lantern(s, x, wall - 0.35, 0.95);
  // A painted pack over the roof says what this is, from a long way off.
  s.at(0, wall + 0.45, 0.55, () => {
    for (const k of [-1, 1]) s.box(k * 0.75, -0.3, 0, 0.12, 0.7, 0.12, C.woodDark, { bevel: 0.02 });
    s.box(0, 0.25, 0, 2.3, 1.15, 0.14, C.cream, { bevel: 0.05 });
    s.box(0, 0.2, -0.02, 2.46, 1.28, 0.1, accent(), { bevel: 0.05 });
    s.box(0, 0.42, 0.1, 0.72, 0.56, 0.08, C.wood, { bevel: 0.05 });
    s.box(0, 0.94, 0.1, 0.62, 0.17, 0.09, darker(C.red, 0.05), { bevel: 0.05 });
    s.both(() => s.box(0.19, 0.42, 0.13, 0.08, 0.56, 0.06, C.woodDark, { bevel: 0.015 }));
    s.box(0, 0.62, 0.14, 0.2, 0.14, 0.05, metal(C.gold), { bevel: 0.015 });
  });
}

/** Where packs are tied up. The two at it stand at its +z side. */
export function packTable(s: Sculpt) {
  const top = 0.72;
  for (const x of [-0.95, 0.95]) for (const z of [-0.3, 0.3]) s.box(x, 0, z, 0.11, top, 0.11, C.woodDark, { bevel: 0.02 });
  if (s.mid) s.box(0, 0.2, 0, 1.9, 0.07, 0.5, C.wood, { bevel: 0.02 });
  s.box(0, top - 0.08, 0, 2.2, 0.1, 0.8, C.woodLight, { bevel: 0.03 });
  // Half a pack at each place, low enough to see faces over it.
  s.box(-0.52, top + 0.02, -0.05, 0.5, 0.24, 0.42, C.wood, { bevel: 0.03 });
  s.box(-0.52, top + 0.1, -0.05, 0.53, 0.04, 0.45, 0xd8c08c, { bevel: 0.012 });
  s.ball(0.5, top + 0.15, -0.05, [0.27, 0.15, 0.22], 0xe6d6ae, { seg: 12, pow: 2.6, shade: [0.8, 1.04] });
  if (s.mid) {
    s.box(0.5, top + 0.02, -0.05, 0.05, 0.29, 0.45, 0xd8c08c, { bevel: 0.012 });
    s.lathe(0, top + 0.02, 0.1, [[0.05, 0], [0.13, 0], [0.14, 0.05], [0.13, 0.1], [0.05, 0.1]], 0xd8c08c, { seg: 12 });
    s.box(-0.5, 0.27, 0, 0.6, 0.26, 0.4, 0x8a6a4a, { bevel: 0.03 });
    s.box(0.45, 0.27, 0, 0.5, 0.3, 0.38, C.teal, { bevel: 0.05 });
  }
}
