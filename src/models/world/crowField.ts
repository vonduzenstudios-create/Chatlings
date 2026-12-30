import { C, darker, lighter, primary } from '../kit/paint';
import { rng } from '../kit/rng';
import { type Sculpt, type V3 } from '../kit/sculpt';

/** Crow Field: its hedges and pumpkins, and the giant scarecrow, in the parts that move by themselves. */

const BURLAP = 0xd2ab6c, STRAW = 0xe8c65c, SEAM = 0x6b4a2f, COAT = 0x4d6a7c, LINING = 0x8f3f38, HAT = 0xc99a45;

/** 3 m of hedge and a bit, so that the next piece grows into it. */
export function hedge(s: Sculpt, v: number) {
  const r = rng(v * 23 + 5), leaf = primary();
  s.box(0, 0, 0, 3.1, 1.12, 0.78, primary(s.mid ? 0.6 : 0.78), { bevel: 0.2 });
  const n = s.mid ? 6 : 3;
  for (let i = 0; i < n; i++) s.blob(-1.35 + (i / (n - 1)) * 2.7, 0.82 + r() * 0.12, (r() - 0.5) * 0.12, [0.46, 0.5, 0.5], leaf, { seed: v * 7 + i, detail: 1, shade: [0.66, 1.12] });
  if (s.mid) for (let i = 0; i < 10; i++) s.blob(-1.35 + Math.floor(i / 2) * 0.675, 0.24 + r() * 0.2, (i % 2 ? 1 : -1) * 0.24, [0.42, 0.36, 0.3], leaf, { seed: v + i, detail: 1, shade: [0.6, 1] });
}

export function pumpkin(s: Sculpt, v: number) {
  const n = s.mid ? 8 : 5, c = v ? 0xe8842c : 0xf09a3a;
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; s.ball(Math.sin(a) * 0.17, 0.28, Math.cos(a) * 0.17, [0.2, 0.27, 0.2], i % 2 ? c : darker(c, 0.06), { seg: 9, shade: [0.75, 1.05] }); }
  s.tube([[0, 0.48, 0], [0.02, 0.6, 0], [0.1, 0.68, 0.03]], [0.05, 0.04, 0.035], C.leafDark, { seg: 5 });
}

/** A bundle of straws that spread out from one point. */
function straw(s: Sculpt, at: V3, to: V3, count: number, long: number, spread: number, seed: number) {
  const r = rng(seed), n = s.fine ? count : Math.ceil(count * 0.6);
  for (let i = 0; i < n; i++) {
    const d = to.map((q) => q + (r() - 0.5) * 2 * spread) as [number, number, number], l = (long * (0.65 + r() * 0.5)) / (Math.hypot(...d) || 1);
    const start: V3 = [at[0] + (r() - 0.5) * 0.3, at[1] + (r() - 0.5) * 0.3, at[2] + (r() - 0.5) * 0.3];
    s.tube([start, [start[0] + d[0] * l, start[1] + d[1] * l, start[2] + d[2] * l]], [0.05, 0.022], i % 3 ? STRAW : darker(STRAW, 0.16), { seg: 4, caps: 'flat' });
  }
}

/** A square of other cloth with big stitches round it. It faces +z. */
function patch(s: Sculpt, x: number, y: number, z: number, w: number, color: number, turn: number, tilt = 0, ry = 0) {
  s.at(x, y, z, () => {
    s.box(0, 0, 0, w, w * 0.9, 0.07, color, { centre: true, bevel: 0.03 });
    if (s.mid) for (let i = 0; i < 4; i++) s.at(0, 0, 0.04, () => { for (const k of [-0.3, 0, 0.3]) s.box(k * w, w * 0.45, 0, 0.05, w * 0.2, 0.05, C.cream, { centre: true, bevel: 0.01 }); }, { rz: (i * Math.PI) / 2 });
  }, { rz: turn, rx: tilt, ry });
}

/** The post, the crossbar and the coat, 9 m tall and facing +z. The head comes on top of the collar at 8.3 m. */
export function scarecrowBody(s: Sculpt) {
  s.cyl(0, -0.3, 0, 0.36, 0.3, 9, C.wood, { seg: 10, shade: [0.72, 1] });
  s.blob(0, 0.05, 0, [1.1, 0.4, 1.1], C.dirt, { seed: 3, detail: 1 });
  // The crossbar sags a little to one side.
  s.at(0, 7.25, 0, () => s.at(-6, 0, 0, () => s.cyl(0, 0, 0, 0.2, 0.2, 12, C.wood, { seg: 8 }), { rz: -Math.PI / 2 }), { rz: 0.035 });
  // The coat, wider at the bottom, with a ragged hem.
  s.lathe(0, 0, 0, [[1.95, 3.5], [1.72, 4.6], [1.4, 6], [1.42, 7.1], [1.15, 7.8], [0.5, 8.25]], COAT, { seg: 20, smooth: true, flat: 0.62, shade: [0.72, 1.08] });
  s.lathe(0, 0, 0, [[0.2, 4.1], [1.9, 3.52]], darker(LINING, 0.2), { seg: 20, flat: 0.62 });
  const rags = s.mid ? 17 : 9;
  for (let i = 0; i < rags; i++) { const a = (i / rags) * Math.PI * 2; s.at(Math.sin(a) * 1.9, 3.75, Math.cos(a) * 1.18, () => s.slab(0, 0, 0, [[-0.36, 0], [0.36, 0], [0.05 + (i % 3) * 0.1, -0.5 - ((i * 5) % 4) * 0.16]], 0.07, darker(COAT, i % 2 ? 0.1 : 0.2), { bevel: 0.01 }), { ry: Math.atan2(Math.sin(a) / 1.9, Math.cos(a) / 1.18) }); }
  straw(s, [0, 3.9, 0], [0, -1, 0], 30, 1.5, 0.85, 4);
  // Legs with nothing in them. One boot has gone missing.
  for (const k of [-1, 1]) {
    s.tube([[k * 0.62, 4.2, 0], [k * 0.72, 2.9, 0.12], [k * 0.66, 1.9, -0.05]], [0.46, 0.42, 0.36], 0x8a6f4a, { seg: 10, smooth: 8, flat: 0.7, shade: [0.8, 1.05] });
    if (k > 0) {
      s.box(k * 0.66, 1.15, 0.1, 0.62, 0.8, 0.75, C.woodDark, { bevel: 0.16 });
      s.box(k * 0.66, 1.05, 0.38, 0.66, 0.42, 1.2, C.woodDark, { bevel: 0.16 });
    } else straw(s, [k * 0.66, 2, 0], [0, -1, 0], 12, 0.85, 0.4, 9);
  }
  s.both((side) => {
    const y = 7.25 + side * 0.17;
    // Sleeves that hang off the bar, with straw and an old glove at the end.
    s.tube([[1, 7.35, 0], [2.9, y + 0.12, 0], [4.9, y - 0.05, 0]], [0.62, 0.72, 0.86], COAT, { seg: 12, smooth: 8, caps: 'flat', flat: 0.9, shade: [0.74, 1.06] });
    if (s.mid) for (let i = 0; i < 5; i++) s.at(1.7 + i * 0.75, y - 0.52, 0, () => s.slab(0, 0, 0, [[-0.4, 0.2], [0.4, 0.2], [0.1, -0.55 - (i % 2) * 0.3]], 0.1, darker(COAT, 0.14), { bevel: 0.01 }));
    straw(s, [4.9, y, 0], [1, -0.1, 0], 22, 1.15, 0.6, 12 + side);
    s.at(5.9, y - 0.12, 0, () => {
      s.ball(0, 0, 0, [0.42, 0.48, 0.24], C.cream, { seg: 12 });
      for (let i = 0; i < 4; i++) s.tube([[-0.25 + i * 0.17, -0.3, 0], [-0.3 + i * 0.2, -0.95 - (i % 3 ? 0.12 : 0), 0.05]], [0.11, 0.09], C.cream, { seg: 7 });
      s.tube([[-0.32, 0.05, 0.1], [-0.55, -0.35, 0.28]], [0.11, 0.09], C.cream, { seg: 7 });
    }, { rz: side * 0.12 });
  });
  // A rope for a belt, buttons that don't match, and what was at hand to mend it.
  s.lathe(0, 5.75, 0, [[1.5, 0], [1.56, 0.1], [1.5, 0.2]], STRAW, { seg: 20, flat: 0.62 });
  s.tube([[0.35, 5.8, 0.95], [0.5, 5.3, 1.08], [0.42, 4.75, 1.12]], 0.07, STRAW, { seg: 6 });
  for (const [y, c] of [[7.15, C.red], [6.45, C.yellow], [5.2, C.cream]] as const) s.at(0, y, 0.87 + (7.15 - y) * 0.09, () => s.cyl(0, 0, 0, 0.19, 0.19, 0.1, c, { seg: 12 }), { rx: Math.PI / 2 });
  for (const back of [0, Math.PI]) s.at(0, 0, 0, () => {
    patch(s, -0.72, 6.6, 0.84, 0.72, LINING, 0.2, -0.05, -0.4);
    patch(s, 0.8, 4.7, 1.0, 0.95, 0xcf9a48, -0.15, -0.12, 0.42);
    if (back) patch(s, 0.25, 6.1, 0.9, 0.8, 0x5f8a62, 0.1, -0.08, 0.1);
  }, { ry: back });
  // A scarf, thrown over the shoulder.
  s.lathe(0, 7.85, 0, [[0.62, 0], [0.95, 0.14], [0.98, 0.38], [0.6, 0.55]], C.red, { seg: 16, smooth: true, flat: 0.85 });
  s.tube([[-0.5, 8.1, -0.55], [-0.75, 7.3, -1], [-0.6, 6.3, -1.1]], [0.32, 0.36, 0.4], C.red, { seg: 8, smooth: 6, flat: 0.35, caps: 'flat' });
}

/** The head on its own, 3.1 m across, facing +z, with its middle at the origin. Its eyes are drawn by the view, because they light up. */
export function scarecrowHead(s: Sculpt) {
  s.ball(0, 0, 0, [1.55, 1.42, 1.42], BURLAP, { seg: 26, pow: 2.5, shade: [0.76, 1.08] });
  // Tied up at the neck, with straw coming out.
  s.lathe(0, -1.68, 0, [[0.95, 0], [0.62, 0.22], [0.66, 0.34], [1.02, 0.52]], darker(BURLAP, 0.1), { seg: 16, smooth: true });
  s.lathe(0, -1.5, 0, [[0.64, 0], [0.72, 0.08], [0.64, 0.16]], SEAM, { seg: 14 });
  straw(s, [0, -1.55, 0], [0, -0.6, 0], 18, 0.8, 1, 21);
  // Hair, on both sides under the hat.
  s.both((side) => straw(s, [1.2, 0.75, 0.1], [0.8, -0.8, 0.05], 13, 1.15, 0.45, 31 + side));
  // A seam over the top, a nose, and a mouth that has never had an opinion.
  if (s.mid) for (let i = 0; i < 7; i++) { const a = -1.15 + i * 0.27; s.at(0, Math.sin(a + 1.2) * 1.4, Math.cos(a + 1.2) * 1.4, () => s.box(0, 0, 0, 0.3, 0.05, 0.05, SEAM, { centre: true, bevel: 0.01 }), { rx: -(a + 1.2), rz: 0.12 }); }
  s.at(0, -0.14, 1.4, () => s.slab(0, 0, 0, [[-0.24, -0.2], [0.24, -0.2], [0, 0.26]], 0.16, 0xd9763b, { bevel: 0.05 }));
  s.tube([[-0.8, -0.66, 1.19], [-0.4, -0.67, 1.3], [0, -0.67, 1.34], [0.4, -0.67, 1.3], [0.8, -0.66, 1.19]], 0.05, SEAM, { seg: 6 });
  for (let i = 0; i < 7; i++) { const x = -0.72 + i * 0.24; s.box(x, -0.67, 1.36 - x * x * 0.24, 0.055, 0.3, 0.06, SEAM, { centre: true, bevel: 0.01 }); }
  // One cheek has been mended.
  patch(s, 0.98, -0.36, 1.02, 0.46, 0xb7734d, 0.25, 0, 0.72);
  // Buttons for eyes, one larger than the other.
  for (const [x, y, r, c] of EYES) s.at(x, y, 1.27, () => {
    s.at(0, 0, 0, () => s.cyl(0, 0, 0, r, r, 0.15, c, { seg: 22 }), { rx: Math.PI / 2 });
    s.at(0, 0, 0.13, () => s.lathe(0, 0, 0, [[r * 0.98, 0], [r, 0.07], [r * 0.8, 0.07], [r * 0.76, 0]], darker(c, 0.25), { seg: 22 }), { rx: Math.PI / 2 });
    // Lids at half mast.
    s.ball(0, r * 0.32, 0.02, [r * 1.18, r * 0.95, 0.27], lighter(BURLAP, 0.06), { seg: 14, from: 0, to: 0.47, shade: [0.86, 1.02] });
  }, { ry: x * 0.55, rx: -y * 0.3 });
}

/** Where its eyes are on its head: across, up, how large, and which button. */
export const EYES: [x: number, y: number, r: number, color: number][] = [[-0.6, 0.3, 0.38, 0x2b2f3a], [0.6, 0.32, 0.31, 0x3a2b2b]];

/** Its hat. The origin is where it sits on the head. */
export function scarecrowHat(s: Sculpt) {
  s.lathe(0, 0, 0, [[1.1, 0.02], [2.05, -0.16], [2.55, 0.02], [2.5, 0.1], [2, 0], [1.25, 0.2]], HAT, { seg: 24, smooth: true, shade: [0.85, 1.05] });
  s.lathe(0, 0.12, 0, [[1.28, 0], [1.34, 0.12], [1.3, 0.36]], LINING, { seg: 20 });
  s.tube([[0, 0.3, 0], [0.02, 1.05, -0.02], [-0.12, 1.75, -0.18], [-0.55, 2.3, -0.5]], [1.22, 0.92, 0.52, 0.12], HAT, { seg: 18, smooth: 10 });
  patch(s, 0.42, 0.95, 0.83, 0.6, 0x5f8a62, -0.2, -0.36, 0.4);
  // Straw that has come loose along the brim.
  const r = rng(8);
  if (s.mid) for (let i = 0; i < 26; i++) { const a = r() * 6.3; s.tube([[Math.sin(a) * 2.35, 0.03, Math.cos(a) * 2.35], [Math.sin(a + 0.1) * (2.75 + r() * 0.3), -0.05 - r() * 0.2, Math.cos(a + 0.1) * (2.75 + r() * 0.3)]], [0.035, 0.015], STRAW, { seg: 4 }); }
}
