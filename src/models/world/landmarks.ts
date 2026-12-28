import { accent, C, darker, Glow, lighter, lit, metal, pulse, secondary, type Paint } from '../kit/paint';
import { rng } from '../kit/rng';
import { Motion, type Sculpt, type V2, type V3 } from '../kit/sculpt';
import { barrel } from './houses';
import { bush, chimney, door, gableRoof, hangingSign, hipRoof, lantern, ROOF, TRIM, WALL, walls, window } from './parts';
import { fishShape } from './props';

/** Bigger buildings that give the skyline a shape, and the places where people work. */

/** A clock face. The hands sit at ten past ten, like in every shop window. */
function clock(s: Sculpt, r: number) {
  s.at(0, 0, 0, () => { s.cyl(0, 0, 0, r * 1.16, r * 1.16, 0.12, metal(C.gold, 0.5), { seg: 24, bevel: 0.03 }); s.cyl(0, 0.09, 0, r, r, 0.07, lit(0xfdf3d8), { seg: 24, bevel: 0.01 }); }, { rx: Math.PI / 2 });
  if (!s.mid) return;
  const hand = (a: number, l: number, w: number) => s.at(0, 0, 0.18, () => s.box(0, -0.08 * r, 0, w, l * r, 0.03, C.ink, { bevel: 0.01, taper: 0.6 }), { rz: -a });
  hand((10.17 / 12) * Math.PI * 2, 0.58, 0.1 * r);
  hand((10 / 60) * Math.PI * 2, 0.86, 0.07 * r);
  if (s.fine) for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; s.at(Math.sin(a) * r * 0.82, Math.cos(a) * r * 0.82, 0.17, () => s.box(0, 0, 0, 0.05 * r * (i % 3 ? 1 : 1.6), 0.16 * r, 0.02, C.ink, { centre: true, bevel: 0.004 }), { rz: -a }); }
}

/** Column with a base and a cap. */
const column = (s: Sculpt, x: number, y: number, z: number, h: number, r: number, paint: Paint) => {
  s.box(x, y, z, r * 2.7, 0.18, r * 2.7, paint, { bevel: 0.04 });
  s.cyl(x, y + 0.16, z, r, r * 0.84, h - 0.36, paint, { seg: 14, bevel: 0.02 });
  s.box(x, y + h - 0.22, z, r * 2.7, 0.22, r * 2.7, paint, { bevel: 0.05 });
};

/** Town hall with a clock tower, a columned porch and a balcony for speeches. */
export function townHall(s: Sculpt) {
  const w = 12, d = 7.4, h = 6, stone = C.stoneLight;
  s.box(0, 0, 0, w + 0.7, 0.5, d + 0.7, C.stone, { bevel: 0.08 });
  s.at(0, 0.5, 0, () => {
    walls(s, w, h, d, WALL, { foot: 0.5 });
    s.box(0, h - 0.35, 0, w + 0.4, 0.4, d + 0.4, TRIM, { bevel: 0.08 });
    hipRoof(s, w, d, h, 2.3, 0.42);
    s.box(0, 3.05, 0, w + 0.16, 0.2, d + 0.16, TRIM, { bevel: 0.05 });
    for (const x of [-4.7, -3, 3, 4.7]) for (const y of [1.65, 4.35]) window(s, x, y, d / 2, 0.95, 1.55, { arch: y > 3, hood: y < 3, panes: [2, 3] });
    for (const x of [-4.2, -1.4, 1.4, 4.2]) for (const y of [1.7, 4.4]) window(s, x, y, -d / 2, 0.95, 1.5, { panes: [2, 3] }, Math.PI);
    for (const k of [1, -1]) for (const z of [-1.9, 1.9]) for (const y of [1.7, 4.4]) window(s, (k * w) / 2, y, z, 0.95, 1.5, { panes: [2, 3] }, (k * Math.PI) / 2);
    // Porch.
    door(s, 0, 0, d / 2, { w: 1.7, h: 2.35, double: true, arch: false, steps: 0 });
    for (const x of [-1.95, -0.98 * 1.35, 0.98 * 1.35, 1.95]) if (s.mid || Math.abs(x) > 1.5) column(s, x, 0, d / 2 + 1.35, 3, 0.17, stone);
    s.box(0, 3, d / 2 + 0.85, 4.6, 0.28, 1.85, stone, { bevel: 0.05 });
    // Balcony.
    window(s, 0, 4.45, d / 2, 1.5, 2, { arch: true, panes: [2, 3], sill: false });
    const rail = s.fine ? 13 : 7;
    if (s.mid) for (let i = 0; i < rail; i++) s.cyl(-2.1 + (i / (rail - 1)) * 4.2, 3.28, d / 2 + 1.62, 0.07, 0.05, 0.55, stone, { seg: 7 });
    s.box(0, 3.8, d / 2 + 1.62, 4.5, 0.13, 0.2, stone, { bevel: 0.03 });
    for (const k of [-1, 1]) s.box(k * 2.16, 3.28, d / 2 + 0.9, 0.18, 0.62, 1.55, stone, { bevel: 0.03 });
    // Tower.
    s.box(0, h, 0.6, 3.5, 5.4, 3.5, WALL, { bevel: 0.05, shade: [0.9, 1] });
    if (s.mid) for (const x of [-1, 1]) for (const z of [-1, 1]) s.box(x * 1.68, h + 0.6, 0.6 + z * 1.68, 0.36, 4.8, 0.36, TRIM, { bevel: 0.04 });
    s.box(0, h + 5.2, 0.6, 4, 0.36, 4, TRIM, { bevel: 0.08 });
    for (let k = 0; k < 4; k++) s.at(0, h + 3.7, 0.6, () => s.at(0, 0, 1.76, () => clock(s, 1.05)), { ry: (k * Math.PI) / 2 });
    // Open belfry.
    s.at(0, h + 5.55, 0.6, () => {
      for (const x of [-1, 1]) for (const z of [-1, 1]) s.box(x * 1.25, 0, z * 1.25, 0.4, 1.7, 0.4, TRIM, { bevel: 0.05 });
      if (s.mid) { s.lathe(0, 0.35, 0, [[0.62, 0], [0.56, 0.08], [0.42, 0.5], [0.36, 0.78], [0.16, 0.9], [0, 0.92]], metal(C.brass, 0.7), { seg: 16 }); s.ball(0, 0.36, 0, 0.12, metal(C.steelDark), { seg: 8 }); s.box(0, 1.25, 0, 2.3, 0.14, 0.14, C.woodDark, { bevel: 0.03 }); }
      s.box(0, 1.7, 0, 3.3, 0.24, 3.3, TRIM, { bevel: 0.06 });
      const rows = s.mid ? 6 : 1;
      for (let i = 0; i < rows; i++) { const a = 1 - i / rows, b = 1 - (i + 1) / rows; s.box(0, 1.94 + (i * 3) / rows, 0, 3.2 * a ** 1.15 + 0.08, 3 / rows + 0.01, 3.2 * a ** 1.15 + 0.08, i % 2 ? secondary(0.9) : ROOF, { bevel: 0.03, taper: (b ** 1.15 * 3.2 + 0.02) / (3.2 * a ** 1.15 + 0.08) }); }
      s.cyl(0, 4.8, 0, 0.06, 0.03, 1.1, metal(C.gold), { seg: 7 });
      s.ball(0, 5.05, 0, 0.17, metal(C.gold), { seg: 10 });
    });
    if (s.mid) for (const x of [-1.25, 1.25]) lantern(s, x, 2.1, d / 2 + 0.2);
  });
  // Steps up to the door.
  for (let i = 0; i < 3; i++) s.box(0, 0, d / 2 + 2.05 + i * 0.34, 4.8 + i * 0.35, 0.5 - i * 0.165, 0.7, stone, { bevel: 0.03 });
  if (s.mid) for (const x of [-4.2, 4.2]) { bush(s, x, 0, d / 2 + 0.95, 0.55, x > 0 ? 2 : 5); bush(s, x * 0.78, 0, d / 2 + 0.9, 0.42, x > 0 ? 7 : 3); }
  s.grounded(1.4);
}

/** A big gold coin standing upright with its middle at the origin, with a star on both faces. */
function coin(s: Sculpt, r: number, thick: number) {
  s.at(0, 0, 0, () => s.cyl(0, -thick / 2, 0, r, r, thick, metal(C.gold, 0.6), { seg: 30, bevel: 0.02 }), { rx: Math.PI / 2 });
  if (s.mid) s.tube(Array.from({ length: s.fine ? 32 : 16 }, (_, i): V3 => { const a = (i / (s.fine ? 32 : 16)) * Math.PI * 2; return [Math.sin(a) * r * 0.93, Math.cos(a) * r * 0.93, 0]; }), thick * 0.72, metal(lighter(C.gold, 0.12), 0.6), { closed: true, seg: 8 });
  const star = Array.from({ length: 10 }, (_, i): V2 => { const a = (i / 10) * Math.PI * 2, q = r * (i % 2 ? 0.28 : 0.64); return [Math.sin(a) * q, Math.cos(a) * q]; });
  s.slab(0, 0, 0, star, thick + 0.09, metal(darker(C.brass, 0.12), 0.5), { bevel: 0.02 });
}

/** A teller window: a barred opening with a counter, and light behind it. (0, 0) is on the ground against the wall. */
function teller(s: Sculpt, x: number, z: number) {
  s.at(x, 0, z, () => {
    window(s, 0, 1.85, 0, 0.74, 1.35, { arch: true, panes: [1, 1], sill: false });
    if (s.fine) {
      for (const k of [-0.22, 0, 0.22]) s.cyl(k, 1.36, 0.16, 0.022, 0.022, k ? 0.98 : 1.12, metal(C.brass, 0.7), { seg: 6 });
      s.box(0, 1.92, 0.16, 0.72, 0.05, 0.05, metal(C.brass, 0.7), { bevel: 0.01 });
      // A dish for the coins.
      s.cyl(0, 1.13, 0.3, 0.1, 0.14, 0.05, metal(C.brass, 0.7), { seg: 10 });
      for (const [cx, cy] of [[0.02, 1.16], [-0.04, 1.19]]) s.cyl(cx, cy, 0.3, 0.055, 0.055, 0.025, metal(C.gold), { seg: 8, bevel: 0.005 });
    }
    s.box(0, 1.03, 0.24, 0.94, 0.11, 0.5, C.woodDark, { bevel: 0.03 });
    if (s.mid) s.box(0, 0.34, 0.1, 0.8, 0.7, 0.2, secondary(0.8), { bevel: 0.03 });
  });
}

/** The bank: a small temple to money. A gold coin turns above the gable, so it can be told from every side and from above. */
export function bank(s: Sculpt) {
  const h = 3.75, front = 1.95, back = -2.45, deep = front - back, mid = (front + back) / 2, stone = 0xf1ecdc;
  // Paving where the customers stand. It is almost flat, so nobody has to climb it.
  s.box(0, 0, 2.55, 6.9, 0.04, 1.3, C.stone, { bevel: 0.01 });
  s.at(0, 0, mid, () => {
    walls(s, 6.4, h, deep, WALL, { foot: 0.34, corners: false });
    for (const k of [1, -1]) for (const z of [-1.1, 1.1]) window(s, k * 3.2, 2, z, 0.85, 1.7, { arch: true, panes: [2, 3] }, (k * Math.PI) / 2);
    for (const x of [-1.9, 0, 1.9]) window(s, x, 2, -deep / 2, 0.85, 1.7, { arch: true, panes: [2, 3] }, Math.PI);
  });
  for (const x of [1.47, 2.72]) for (const k of [-1, 1]) teller(s, k * x, front);
  door(s, 0, 0.04, front, { w: 1.02, h: 2.25, double: true, steps: 0, paint: secondary(0.72) });
  if (s.mid) {
    // Fanlight over the door.
    s.box(0, 2.62, front + 0.03, 1.02, 0.5, 0.14, TRIM, { bevel: 0.03 });
    s.box(0, 2.7, front + 0.07, 0.86, 0.34, 0.12, lit(C.glass, Glow.window), { bevel: 0.02 });
  }
  for (const x of [0.84, 2.1, 3.25]) for (const k of [-1, 1]) column(s, k * x, 0.04, front + 0.26, h - 0.02, 0.165, stone);
  // Beam, cornice and gable.
  s.box(0, h, 0, 6.75, 0.42, 4.96, TRIM, { bevel: 0.05 });
  if (s.mid) s.box(0, h + 0.13, 0, 6.8, 0.15, 5.01, secondary(0.85), { bevel: 0.03 });
  s.box(0, h + 0.4, 0, 6.98, 0.16, 5.08, stone, { bevel: 0.05 });
  if (s.fine) for (let i = 0; i < 17; i++) s.box(-3.2 + i * 0.4, h + 0.28, 2.5, 0.17, 0.12, 0.09, stone, { bevel: 0.015 });
  const eaves = h + 0.55, rise = 1.75;
  s.at(0, 0, 0, () => gableRoof(s, 4.94, 6.3, eaves, rise, { over: 0.2, overEnd: 0.05, thick: 0.18, gable: WALL }), { ry: Math.PI / 2 });
  if (s.mid) for (const k of [1, -1]) s.at(k * 3.3, eaves + 0.02, 2.38, () => { s.box(0, 0, 0, 0.34, 0.2, 0.34, stone, { bevel: 0.04 }); s.ball(0, 0.36, 0, 0.18, metal(C.gold), { seg: 12 }); });
  // Coin over the door, and the turning one on top.
  s.at(0, eaves + 0.66, 2.5, () => coin(s, 0.55, 0.14));
  const top = eaves + rise;
  s.box(0, top - 0.25, 1.35, 0.95, 0.62, 0.95, stone, { bevel: 0.06 });
  s.box(0, top + 0.35, 1.35, 1.12, 0.13, 1.12, stone, { bevel: 0.04 });
  s.moving(Motion.spinY, [0, top, 1.35], () => s.at(0, top + 1.5, 1.35, () => { coin(s, 1.02, 0.2); if (s.mid) s.cyl(0, -1.05, 0, 0.3, 0.16, 0.16, metal(C.brass), { seg: 12 }); }));
  if (s.mid) for (const x of [-0.84, 0.84]) lantern(s, x, 2.45, front + 0.55);
  s.grounded(1.2);
}

/** Lighthouse on a stone foot. The lamp turns. */
export function lighthouse(s: Sculpt) {
  const H = 12.5, n = 5, r = (y: number) => 1.95 - (y / H) * 0.85;
  s.lathe(0, 0, 0, [[2.75, 0], [2.7, 0.7], [2.45, 0.85], [0, 0.85]], C.stone, { seg: 20, shade: [0.8, 1] });
  for (let i = 0; i < n; i++) { const a = (i / n) * H, b = ((i + 1) / n) * H; s.lathe(0, 0.85, 0, [[r(a), a], [r(b), b]], i % 2 ? secondary() : WALL, { seg: 24 }); }
  door(s, 0, 0.85, 1.86, { arch: true, w: 0.95, h: 2, steps: 0, light: true });
  for (let i = 0; i < 4; i++) s.box(0, 0, 2.62 + i * 0.27, 1.6, 0.85 - i * 0.21, 0.45, C.stoneLight, { bevel: 0.03 });
  for (const [a, y] of [[0.15, 4.2], [Math.PI, 5.6], [0.15, 7.6], [Math.PI, 9.4], [1.7, 6.6], [-1.6, 8.4]] as const) s.at(0, 0.85 + y, 0, () => window(s, 0, 0, r(y) - 0.03, 0.55, 0.85, { arch: true, sill: false }), { ry: a });
  // Gallery and lamp room.
  const top = 0.85 + H;
  s.lathe(0, top - 0.55, 0, [[1.1, 0], [1.75, 0.5], [1.85, 0.52], [1.85, 0.72], [0, 0.72]], C.ink, { seg: 22 });
  const posts = s.fine ? 16 : 8;
  if (s.mid) { for (let i = 0; i < posts; i++) { const a = (i / posts) * Math.PI * 2; s.cyl(Math.sin(a) * 1.72, top + 0.15, Math.cos(a) * 1.72, 0.035, 0.035, 0.8, C.ink, { seg: 5 }); } for (const y of [0.55, 0.95]) s.tube(Array.from({ length: 20 }, (_, i): V3 => { const a = (i / 20) * Math.PI * 2; return [Math.sin(a) * 1.72, top + y, Math.cos(a) * 1.72]; }), 0.045, C.ink, { closed: true, seg: 5 }); }
  s.cyl(0, top + 0.15, 0, 0.98, 0.98, 0.35, WALL, { seg: 16 });
  s.moving(Motion.spinY, [0, top, 0], () => {
    s.ball(0, top + 1.08, 0, 0.42, lit(0xfff2c0, Glow.always), { seg: 14 });
    // Lenses on two sides, so the light sweeps round.
    if (s.mid) for (const k of [0, Math.PI]) s.at(0, top + 1.08, 0, () => s.at(0, 0, 0.5, () => { s.lathe(0, 0, 0, [[0.36, 0], [0.36, 0.09], [0.2, 0.16], [0, 0.18]], lit(0xffe08a, Glow.always), { seg: 14 }); }, { rx: Math.PI / 2 }), { ry: k });
    if (s.mid) for (const k of [-1, 1]) s.box(k * 0.62, top + 0.6, 0, 0.06, 0.96, 0.5, C.steelDark, { bevel: 0.02 });
  });
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2; if (s.mid || i % 2) s.box(Math.sin(a) * 0.9, top + 0.45, Math.cos(a) * 0.9, 0.09, 1.3, 0.09, C.ink, { bevel: 0.02 }); }
  s.lathe(0, top + 1.72, 0, [[1.3, 0], [1.32, 0.1], [0.95, 0.42], [0.35, 0.85], [0.16, 0.98], [0, 1.0]], ROOF, { seg: 20 });
  s.ball(0, top + 2.8, 0, 0.17, metal(C.gold), { seg: 10 });
  s.cyl(0, top + 2.9, 0, 0.04, 0.015, 0.9, metal(C.steelDark), { seg: 6 });
  if (s.mid) for (let i = 0; i < 6; i++) { const a = i * 1.07 + 0.7; s.blob(Math.sin(a) * 2.7, 0.1, Math.cos(a) * 2.7, [0.55, 0.4, 0.5], i % 2 ? C.stoneDark : C.stone, { facet: true, seed: i, detail: 1 }); }
  s.grounded(1.6);
}

/** Windmill with turning sails. */
export function windmill(s: Sculpt) {
  const H = 7.6;
  s.lathe(0, 0, 0, [[2.75, 0], [2.65, 1.1], [2.5, 1.25]], C.stone, { seg: 8, from: Math.PI / 8, shade: [0.82, 1] });
  s.lathe(0, 0, 0, [[2.42, 1.2], [1.55, H]], WALL, { seg: 8, from: Math.PI / 8, shade: [0.9, 1] });
  if (s.mid) for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2; s.tube([[Math.sin(a) * 2.44, 1.2, Math.cos(a) * 2.44], [Math.sin(a) * 1.57, H, Math.cos(a) * 1.57]], 0.1, TRIM, { seg: 5, caps: 'flat' }); }
  s.lathe(0, 0, 0, [[2.9, 2.75], [3.05, 2.78], [3.05, 2.94], [0, 2.94]], C.wood, { seg: 8, from: Math.PI / 8 });
  if (s.mid) for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2, b = ((i + 1.5) / 8) * Math.PI * 2, p = (q: number, y: number): V3 => [Math.sin(q) * 2.92, y, Math.cos(q) * 2.92]; s.tube([p(a, 2.9), p(a, 3.7)], 0.05, C.woodDark, { seg: 5 }); s.tube([p(a, 3.65), p(b, 3.65)], 0.05, C.woodDark, { seg: 5 }); s.tube([[Math.sin(a) * 2.25, 1.7, Math.cos(a) * 2.25], p(a, 2.8)], 0.07, C.woodDark, { seg: 5 }); }
  door(s, 0, 0.16, 2.44, { arch: true, w: 1.05, light: true });
  s.at(0, 4.5, 0, () => window(s, 0, 0, 1.88, 0.7, 0.9, { arch: true }));
  for (const a of [Math.PI / 2, -Math.PI / 2, Math.PI]) { s.at(0, 2.05, 0, () => window(s, 0, 0, 2.12, 0.6, 0.7), { ry: a }); s.at(0, 5.6, 0, () => window(s, 0, 0, 1.7, 0.55, 0.7), { ry: a }); }
  // Cap.
  s.lathe(0, H, 0, [[1.85, -0.05], [1.9, 0.1], [1.65, 0.75], [1.0, 1.45], [0.3, 1.8], [0, 1.85]], ROOF, { seg: 16, smooth: true });
  s.ball(0, H + 1.95, 0, 0.18, metal(C.gold), { seg: 8 });
  s.at(0, H + 0.55, 0, () => s.at(0, 0, 0, () => s.cyl(0, 1.2, 0, 0.2, 0.17, 1.3, C.woodDark, { seg: 9 }), { rx: Math.PI / 2 }));
  s.moving(Motion.spinZ, [0, H + 0.55, 2.5], () => s.at(0, H + 0.55, 2.42, () => {
    s.ball(0, 0, 0.06, 0.32, C.woodDark, { seg: 10 });
    for (let i = 0; i < 4; i++) s.at(0, 0, i * 0.01, () => {
      s.box(0, 0.1, 0, 0.13, 5, 0.12, C.woodDark, { bevel: 0.03 });
      s.box(0.42, 1.1, 0.0, 0.8, 3.85, 0.05, 0xf3ead2, { bevel: 0.01, shade: [0.94, 1] });
      if (s.mid) { for (let k = 0; k < (s.fine ? 9 : 5); k++) s.box(0.42, 1.12 + (k * 3.78) / (s.fine ? 8 : 4), 0.05, 0.88, 0.05, 0.05, C.wood, { centre: true, bevel: 0.01 }); for (const x of [0.42, 0.84]) s.box(x, 1.08, 0.05, 0.05, 3.9, 0.05, C.wood, { bevel: 0.01 }); }
    }, { rz: (i * Math.PI) / 2 + 0.35 });
  }));
  if (s.mid) { for (const [x, z, k] of [[2.6, 1.7, 0], [2.95, 1.0, 1], [2.55, 1.2, 2]]) s.ball(x, k === 2 ? 0.75 : 0.32, z, [0.36, 0.34, 0.3], [0xe3cf9f, 0xd8c08c, 0xecd9ae][k], { seg: 9, pow: 2.6 }); bush(s, -2.6, 0, 1.6, 0.5, 3); }
  s.grounded(1.4);
}

/** Boathouse on the shore: big open door, boats and nets inside. */
export function boathouse(s: Sculpt) {
  const w = 6.4, d = 7, h = 3.4;
  s.box(0, 0, 0, w + 0.5, 0.32, d + 0.9, C.wood, { bevel: 0.04 });
  if (s.fine) for (let i = 0; i < 16; i++) s.box(0, 0.31, -d / 2 - 0.2 + i * 0.5, w + 0.5, 0.04, 0.44, i % 2 ? C.wood : darker(C.wood, 0.1), { bevel: 0.015 });
  // Three walls, leaving the front open.
  for (const k of [-1, 1]) s.box(k * (w / 2 - 0.1), 0.32, 0, 0.2, h, d, WALL, { bevel: 0.03, shade: [0.86, 1] });
  s.box(0, 0.32, -d / 2 + 0.1, w, h, 0.2, WALL, { bevel: 0.03, shade: [0.86, 1] });
  s.box(0, 0.33, 0, w - 0.4, 0.02, d - 0.3, 0x4a3a30);
  for (const k of [-1, 1]) { s.box(k * (w / 2 - 0.65), 0.32, d / 2 - 0.1, 1.3, h, 0.2, WALL, { bevel: 0.03, shade: [0.86, 1] }); s.box(k * (w / 2 - 1.36), 0.32, d / 2 - 0.05, 0.2, h - 0.3, 0.3, TRIM, { bevel: 0.03 }); }
  s.box(0, h - 0.25, d / 2 - 0.1, w, 0.58, 0.24, WALL, { bevel: 0.03 });
  s.box(0, h - 0.22, d / 2 + 0.02, 4, 0.2, 0.26, TRIM, { bevel: 0.03 });
  s.at(0, 0, 0, () => gableRoof(s, d, w, h + 0.32, 2.3, { overEnd: 0.55 }), { ry: Math.PI / 2 });
  for (const k of [1, -1]) for (const z of [-1.8, 1.2]) window(s, (k * w) / 2, 2.1, z, 0.9, 1, {}, (k * Math.PI) / 2);
  window(s, 0, h + 1.35, d / 2, 0.8, 0.9, { arch: true, sill: false });
  // Boat on a cradle, oars, floats and a net.
  if (s.mid) {
    s.at(0.1, 0.65, 0.5, () => { s.ball(0, 0.2, 0, [0.72, 0.5, 2], secondary(), { seg: 14, pow: 2.3, from: 0.5 }); s.ball(0, 0.18, 0, [0.62, 0.1, 1.85], C.woodLight, { seg: 14, pow: 2.3 }); for (const z of [-0.8, 0.4]) s.box(0, 0.2, z, 1.2, 0.07, 0.26, C.wood, { bevel: 0.02 }); for (const z of [-1, 1]) s.box(0, -0.35, z, 1.3, 0.2, 0.2, C.woodDark, { bevel: 0.03 }); }, { rx: -0.03 });
    [C.red, C.yellow, C.white, C.teal].forEach((c, i) => s.ball(-w / 2 - 0.12, 2.35 - (i % 2) * 0.5, -0.9 + i * 0.42, [0.13, 0.2, 0.13], c, { seg: 9 }));
    s.at(w / 2 + 0.12, 0.35, 2.6, () => { for (const k of [-0.16, 0.16]) s.at(0, 0, k, () => { s.cyl(0, 0, 0, 0.035, 0.035, 2.2, C.woodLight, { seg: 6 }); s.box(0, 1.9, 0, 0.04, 0.65, 0.2, C.woodLight, { bevel: 0.015 }); }, { rx: k * 0.5 }); });
  }
  barrel(s, w / 2 - 0.5, 0.32, d / 2 + 0.35, 0.85);
  s.at(0, h - 0.0, d / 2 + 0.18, () => { s.box(0, 0.45, 0, 1.9, 0.62, 0.1, C.woodDark, { bevel: 0.03 }); s.at(0, 0.76, 0.1, () => fishShape(s, C.gold, 0.62), { ry: Math.PI / 2 }); });
  s.grounded();
}

/** Open-fronted forge with a glowing hearth. */
export function smithy(s: Sculpt) {
  const w = 6.6, d = 5.4, h = 3.1, wood = C.woodDark;
  s.box(0, 0, 0, w + 0.3, 0.22, d + 0.3, C.stoneDark, { bevel: 0.04 });
  // Closed half on the left.
  s.at(-1.75, 0.2, 0, () => { walls(s, 3.1, h, d, C.stone, { corners: false, foot: 0.5 }); window(s, 0, 1.75, d / 2, 1, 1); window(s, -1.55, 1.75, 0, 0.9, 1, {}, -Math.PI / 2); window(s, 0, 1.75, -d / 2, 0.9, 1, {}, Math.PI); });
  if (s.fine) { const r = rng(7); for (let i = 0; i < 22; i++) s.box(-1.75 + (r() - 0.5) * 2.7, 0.7 + r() * 2.2, d / 2 + 0.005, 0.3 + r() * 0.2, 0.16, 0.05, r() > 0.5 ? C.stoneLight : C.stoneDark, { bevel: 0.03 }); }
  // Open half on posts.
  for (const z of [-1, 1]) s.box(w / 2 - 0.2, 0.2, z * (d / 2 - 0.2), 0.28, h, 0.28, wood, { bevel: 0.04 });
  s.box(0.15, 0.2 + h - 0.24, d / 2 - 0.2, w - 0.1, 0.28, 0.28, wood, { bevel: 0.04 });
  s.box(1.5, 0.2, -d / 2 + 0.15, 3.4, h, 0.24, C.stone, { bevel: 0.03 });
  s.at(0, 0, 0, () => gableRoof(s, w, d, h + 0.2, 1.9, { gable: C.woodLight }));
  // Hearth.
  s.at(1.4, 0.2, -1.55, () => {
    s.box(0, 0, 0, 2.1, 0.95, 1.6, C.stoneDark, { bevel: 0.06 });
    s.box(0, 0.9, 0.05, 1.5, 0.14, 1.1, lit(0xff7a2f, Glow.always), { bevel: 0.03 });
    if (s.mid) for (let i = 0; i < 9; i++) s.blob(-0.55 + (i % 3) * 0.52, 1.02, -0.3 + Math.floor(i / 3) * 0.34, 0.19, i % 2 ? pulse(0xffa03c) : 0x3a2f33, { facet: true, seed: i, detail: 1 });
    s.box(0, 2.05, -0.1, 2.3, 1.2, 1.8, C.stone, { taper: [0.4, 0.45], bevel: 0.05 });
    for (const x of [-0.95, 0.95]) s.box(x, 0.9, -0.55, 0.24, 1.25, 0.4, C.stoneDark, { bevel: 0.04 });
  });
  chimney(s, 1.4, h, -1.65, 3.2, C.stone);
  // Anvil on its block, quenching tub, tools on the wall.
  s.at(1.75, 0.2, 0.75, () => { s.cyl(0, 0, 0, 0.4, 0.36, 0.5, C.bark, { seg: 11 }); s.box(0, 0.5, 0, 0.42, 0.12, 0.3, C.steelDark, { bevel: 0.03 }); s.box(0, 0.6, 0, 0.22, 0.16, 0.2, C.steelDark, { bevel: 0.02 }); s.box(0, 0.74, 0, 0.72, 0.18, 0.28, metal(C.steelDark), { bevel: 0.03 }); s.at(0.36, 0.83, 0, () => s.cyl(0, 0, 0, 0.1, 0.01, 0.32, metal(C.steelDark), { seg: 9 }), { rz: -Math.PI / 2 }); });
  barrel(s, 2.7, 0.2, -0.6, 0.9);
  if (s.mid) {
    s.cyl(2.7, 0.98, -0.6, 0.27, 0.27, 0.05, { c: 0x5fb0c8, shine: 0.7 }, { seg: 12 });
    s.at(-0.16, 1.7, 1.1, () => { for (let i = 0; i < 3; i++) { s.box(0.04, -0.4, -i * 0.42, 0.05, 0.7, 0.06, C.woodLight, { bevel: 0.01 }); s.box(0.04, 0.25, -i * 0.42, 0.1, 0.16, 0.28, metal(C.steelDark), { bevel: 0.02 }); } });
    hangingSign(s, -3.35, 2.6, d / 2 - 0.9, C.cream, () => { s.box(0, 0.02, 0, 0.34, 0.1, 0.03, C.ink, { bevel: 0.01 }); s.box(0, -0.12, 0, 0.14, 0.16, 0.03, C.ink, { bevel: 0.01 }); s.box(0, -0.18, 0, 0.26, 0.07, 0.03, C.ink, { bevel: 0.01 }); });
  }
  s.grounded();
}

/** Long open shed with a saw blade, logs going in and planks coming out. */
export function sawmill(s: Sculpt) {
  const w = 9, d = 5.4, h = 3.2;
  s.box(0, 0, 0, w + 0.4, 0.24, d + 0.4, C.dirt, { bevel: 0.05 });
  for (const x of [-1, -0.33, 0.33, 1]) for (const z of [-1, 1]) if (s.mid || Math.abs(x) === 1) s.box(x * (w / 2 - 0.2), 0.2, z * (d / 2 - 0.2), 0.3, h, 0.3, C.wood, { bevel: 0.04 });
  for (const z of [-1, 1]) s.box(0, h - 0.05, z * (d / 2 - 0.2), w, 0.28, 0.3, C.wood, { bevel: 0.04 });
  if (s.mid) for (const x of [-1, -0.33, 0.33, 1]) for (const k of [-1, 1]) if (Math.abs(x + k * 0.1) < 1) s.tube([[x * (w / 2 - 0.2), h - 0.9, d / 2 - 0.2], [x * (w / 2 - 0.2) + k * 0.75, h - 0.05, d / 2 - 0.2]], 0.08, C.wood, { seg: 5 });
  s.box(0, 0.2, -d / 2 + 0.2, w, h, 0.16, C.woodLight, { bevel: 0.02, shade: [0.84, 1] });
  if (s.fine) for (let i = 0; i < 18; i++) s.box(-w / 2 + 0.25 + i * 0.5, 0.2, -d / 2 + 0.3, 0.05, h, 0.03, C.wood, { bevel: 0.01 });
  gableRoof(s, w, d, h + 0.2, 1.8, { gable: C.woodLight });
  // Saw bench.
  s.at(0.3, 0.2, 0.2, () => {
    s.box(0, 0.72, 0, 5.6, 0.16, 1.2, C.woodLight, { bevel: 0.03 });
    for (const x of [-2.5, -0.9, 0.9, 2.5]) s.box(x, 0, 0, 0.2, 0.74, 1, C.woodDark, { bevel: 0.03 });
    s.moving(Motion.spinZ, [0, 1, 0], () => s.at(0, 1, 0, () => {
      s.at(0, 0, -0.03, () => s.cyl(0, 0, 0, 0.72, 0.72, 0.05, metal(C.steel, 0.9), { seg: 28, bevel: 0.01 }), { rx: Math.PI / 2 });
      const n = s.fine ? 24 : 12; if (s.mid) for (let i = 0; i < n; i++) s.at(0, 0, 0, () => s.slab(0, 0.71, 0, [[-0.07, -0.02], [0.07, -0.02], [0.07, 0.1]], 0.04, metal(C.steel, 0.9), { bevel: 0.004 }), { rz: (i / n) * Math.PI * 2 });
      if (s.mid) for (let i = 0; i < 4; i++) s.at(0, 0, 0.03, () => s.box(0, 0.3, 0, 0.09, 0.2, 0.02, C.steelDark, { bevel: 0.005 }), { rz: (i / 4) * Math.PI * 2 });
    }));
    s.at(-2.1, 1.14, 0, () => { s.at(0, 0, 0, () => { s.cyl(0, -1.2, 0, 0.3, 0.3, 2.5, C.bark, { seg: 12 }); s.cyl(0, 1.29, 0, 0.26, 0.26, 0.03, 0xe0b27a, { seg: 12 }); }, { rz: -Math.PI / 2 }); });
    if (s.mid) for (let i = 0; i < 3; i++) s.box(1.9, 0.88 + i * 0.09, -0.1 + i * 0.06, 1.9, 0.08, 0.5, i % 2 ? C.woodLight : 0xe0b27a, { bevel: 0.015 });
  });
  // Stock outside.
  s.at(w / 2 + 0.95, 0, -0.6, () => { for (const [x, y] of [[-0.42, 0.32], [0.24, 0.32], [-0.09, 0.88]]) s.at(x, y, 0, () => { s.cyl(0, -1.6, 0, 0.32, 0.32, 3.2, C.bark, { seg: 11 }); for (const e of [-1.62, 1.6]) s.cyl(0, e, 0, 0.27, 0.27, 0.03, 0xe0b27a, { seg: 11 }); }, { rx: Math.PI / 2 }); });
  s.at(-w / 2 - 0.85, 0, 0.3, () => { for (let i = 0; i < (s.mid ? 6 : 1); i++) s.box((i % 2) * 0.06, s.mid ? i * 0.17 : 0, 0, 0.95, s.mid ? 0.14 : 1, 2.6, i % 2 ? C.woodLight : 0xe0b27a, { bevel: 0.02 }); });
  if (s.mid) s.blob(1.4, 0.2, 1.7, [0.7, 0.42, 0.55], 0xe6c48f, { seed: 2, lumps: 0.1 });
  s.grounded();
}

/** Mine mouth in a rocky hillside, with rails and a cart of ore. */
export function mineEntrance(s: Sculpt) {
  const rockC = C.stoneDark, r = rng(11);
  s.blob(0, 1.6, -2, [4.2, 3.6, 2.7], rockC, { facet: true, seed: 3, lumps: 0.13, detail: 2, shade: [0.72, 1.1] });
  s.blob(-3.1, 0.8, -1, [2.1, 2.2, 1.9], darker(rockC, 0.08), { facet: true, seed: 5, lumps: 0.14, shade: [0.72, 1.08] });
  s.blob(3.1, 0.7, -1.1, [2, 1.9, 1.8], lighter(rockC, 0.06), { facet: true, seed: 8, lumps: 0.14, shade: [0.72, 1.08] });
  s.blob(0.2, 4.3, -2.2, [2.7, 0.95, 1.8], C.grass, { seed: 4, lumps: 0.09, shade: [0.8, 1.05] });
  if (s.mid) { bush(s, -1.7, 4.3, -1.9, 0.5, 3); s.at(1.2, 4.9, -2.4, () => { for (let i = 0; i < 3; i++) s.cyl(0, 0.3 + i * 0.5, 0, 0.75 - i * 0.2, 0.05, 0.85, C.pine, { seg: 9 }); }); }
  // Timber frame around the dark.
  s.at(0, 0, 0.55, () => {
    s.box(0, 0, 0, 2.6, 2.75, 0.5, 0x17141d, { bevel: 0.02 });
    for (const k of [-1, 1]) s.at(k * 1.4, 0, 0.2, () => s.box(0, 0, 0, 0.42, 2.9, 0.5, C.wood, { bevel: 0.06, shade: [0.8, 1] }), { rz: k * 0.05 });
    s.box(0, 2.72, 0.2, 3.6, 0.46, 0.6, C.wood, { bevel: 0.07 });
    if (s.mid) { for (const k of [-1, 1]) { s.tube([[k * 1.3, 2.05, 0.3], [k * 0.75, 2.75, 0.3]], 0.11, C.woodDark, { seg: 6 }); lantern(s, k * 0.95, 2.35, 0.6); } s.box(0, 3.25, 0.2, 1.8, 0.62, 0.14, C.woodDark, { bevel: 0.03 }); for (const k of [-1, 1]) s.at(0, 3.55, 0.3, () => { s.box(0, -0.32, 0, 0.07, 0.62, 0.05, C.woodLight, { bevel: 0.01 }); s.tube([[-0.24, 0.13, 0], [0, 0.25, 0], [0.24, 0.13, 0]], [0.01, 0.05, 0.01], metal(C.steel), { seg: 5, smooth: 6 }); }, { rz: k * 0.7 }); }
  });
  // Rails and a cart.
  for (const x of [-0.42, 0.42]) s.box(x, 0.07, 2.1, 0.08, 0.1, 3.2, metal(C.steelDark), { bevel: 0.02 });
  for (let i = 0; i < (s.mid ? 6 : 3); i++) s.box(0, 0, 0.9 + (i * 3) / (s.mid ? 6 : 3), 1.3, 0.09, 0.2, C.woodDark, { bevel: 0.02 });
  s.at(0, 0.16, 2.4, () => {
    for (const x of [-0.44, 0.44]) for (const z of [-0.38, 0.38]) s.at(x, 0.17, z, () => s.cyl(0, -0.05, 0, 0.17, 0.17, 0.1, C.steelDark, { seg: 11 }), { rz: Math.PI / 2 });
    s.box(0, 0.25, 0, 0.85, 0.62, 1.2, metal(0x6b5a50, 0.3), { taper: [1.25, 1.2], bevel: 0.04 });
    for (let i = 0; i < (s.mid ? 9 : 4); i++) s.blob((r() - 0.5) * 0.65, 0.88 + r() * 0.12, (r() - 0.5) * 0.9, 0.2, i % 3 === 0 ? metal(C.gold) : i % 3 === 1 ? C.stone : 0x6fb6c9, { facet: true, seed: i, detail: 1 });
  });
  s.grounded(1.5);
}

/** Dockside warehouse with a loading hoist. */
export function warehouse(s: Sculpt) {
  const w = 9.4, d = 7.2, h = 4.6;
  walls(s, w, h, d, WALL, { foot: 0.6 });
  s.at(0, 0, 0, () => gableRoof(s, d, w, h, 2.7, { overEnd: 0.3 }), { ry: Math.PI / 2 });
  // Big sliding doors.
  s.box(0, 0, d / 2, 3.7, 3.2, 0.16, TRIM, { bevel: 0.03 });
  for (const k of [-1, 1]) { s.box(k * 0.86, 0.05, d / 2 + 0.08, 1.66, 3, 0.14, secondary(0.85), { bevel: 0.03 }); if (s.mid) { s.at(k * 0.86, 1.55, d / 2 + 0.17, () => { s.box(0, 0, 0, 0.16, 3.2, 0.05, secondary(0.65), { centre: true, bevel: 0.02 }); }, { rz: 0.48 * k }); s.box(k * 0.12, 1.3, d / 2 + 0.2, 0.06, 0.45, 0.08, metal(C.steelDark), { bevel: 0.02 }); } }
  for (const x of [-3.4, 3.4]) window(s, x, 2.6, d / 2, 1, 1.1, { panes: [3, 3] });
  for (const k of [1, -1]) for (const z of [-2.2, 0, 2.2]) window(s, (k * w) / 2, 3, z, 1.1, 1, { panes: [3, 2] }, (k * Math.PI) / 2);
  for (const x of [-2.8, 0, 2.8]) window(s, x, 3, -d / 2, 1.1, 1, { panes: [3, 2] }, Math.PI);
  // Hoist over the loft door.
  s.box(0, h + 0.15, d / 2, 1.5, 1.5, 0.16, secondary(0.75), { bevel: 0.03 });
  s.box(0, h + 1.85, d / 2 + 0.7, 0.24, 0.24, 1.9, C.woodDark, { bevel: 0.04 });
  if (s.mid) { s.at(0, h + 1.72, d / 2 + 1.35, () => { s.cyl(0, -1.9, 0, 0.022, 0.022, 1.85, C.cream, { seg: 5 }); s.at(0, 0, 0, () => s.cyl(0, -0.07, 0, 0.17, 0.17, 0.14, C.steelDark, { seg: 11 }), { rz: Math.PI / 2 }); s.box(0, -2.55, 0, 0.75, 0.62, 0.75, C.woodLight, { bevel: 0.03 }); s.box(0, -2.3, 0, 0.79, 0.09, 0.79, C.wood, { bevel: 0.02 }); }); }
  // Goods waiting outside.
  for (const [x, y, z, k] of [[-3.7, 0, 0.75, 1], [-2.85, 0, 0.85, 0.8], [-3.5, 0.9, 0.7, 0.75]]) s.at(x, y, d / 2 + z, () => { s.box(0, 0, 0, 0.9 * k, 0.9 * k, 0.9 * k, C.woodLight, { bevel: 0.03 }); for (const e of [0, 0.76]) s.box(0, e * k, 0, 0.96 * k, 0.14 * k, 0.96 * k, C.wood, { bevel: 0.02 }); });
  barrel(s, 3, 0, d / 2 + 0.65, 1); barrel(s, 3.75, 0, d / 2 + 0.8, 1);
  s.grounded();
}

/** A small open shrine. Three kinds: sea, sun and storm. */
export function shrine(s: Sculpt, v: number) {
  const kind = v % 3, tone = [0x2f8f93, 0xe0a83a, 0x55608f][kind], light = pulse([0x6ff0e6, 0xffd873, 0x9fd0ff][kind]);
  for (let i = 0; i < 3; i++) s.cyl(0, i * 0.2, 0, 2.1 - i * 0.28, 2.1 - i * 0.28, 0.21, i % 2 ? C.stone : C.stoneLight, { seg: 22, bevel: 0.04 });
  for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * Math.PI * 2; column(s, Math.sin(a) * 1.32, 0.6, Math.cos(a) * 1.32, 2.5, 0.12, C.stoneLight); }
  s.lathe(0, 3.08, 0, [[1.2, 0], [1.62, 0.02], [1.65, 0.22], [1.5, 0.3], [0, 0.3]], C.stoneLight, { seg: 24 });
  s.lathe(0, 3.36, 0, [[1.52, 0], [1.42, 0.4], [1.02, 0.82], [0.45, 1.05], [0, 1.1]], tone, { seg: 24, smooth: true, shade: [0.85, 1.1] });
  s.cyl(0, 0.6, 0, 0.42, 0.34, 0.75, C.stone, { seg: 14 });
  s.at(0, 1.35, 0, () => {
    if (kind === 0) { s.lathe(0, 0, 0, [[0.12, 0], [0.4, 0.12], [0.5, 0.3], [0.44, 0.3], [0.3, 0.16], [0, 0.12]], C.cream, { seg: 16 }); s.ball(0, 0.36, 0, 0.21, light, { seg: 14 }); }
    else if (kind === 1) { s.ball(0, 0.45, 0, 0.25, light, { seg: 14 }); for (let i = 0; i < 8; i++) s.at(0, 0.45, 0, () => s.cyl(0, 0.27, 0, 0.055, 0.004, i % 2 ? 0.16 : 0.26, metal(C.gold), { seg: 6 }), { rz: (i / 8) * Math.PI * 2 }); }
    else s.slab(0, 0.45, 0, [[0.06, 0.42], [-0.2, 0.0], [-0.02, 0.0], [-0.1, -0.42], [0.2, 0.1], [0.03, 0.1], [0.2, 0.42]], 0.14, light, { bevel: 0.03 });
  });
  s.at(0, 4.45, 0, () => (kind === 0 ? s.at(0, 0.28, 0, () => fishShape(s, C.gold, 0.6), { rx: -1.2 }) : kind === 1 ? s.ball(0, 0.2, 0, 0.22, metal(C.gold), { seg: 12 }) : s.slab(0, 0.32, 0, [[0.04, 0.32], [-0.15, 0], [-0.015, 0], [-0.07, -0.32], [0.15, 0.07], [0.02, 0.07], [0.15, 0.32]], 0.1, metal(C.gold), { bevel: 0.02 })));
  if (s.mid) for (let i = 0; i < 7; i++) { const a = -0.8 + i * 0.27; s.cyl(Math.sin(a) * 1.72, 0.2, Math.cos(a) * 1.72, 0.05, 0.05, 0.14 + (i % 3) * 0.05, C.cream, { seg: 7 }); s.ball(Math.sin(a) * 1.72, 0.42 + (i % 3) * 0.05, Math.cos(a) * 1.72, [0.03, 0.055, 0.03], lit(0xffc45c, Glow.always), { seg: 6 }); }
  s.grounded(0.8);
}

/** Stone block courses on one face of a wall. */
function courses(s: Sculpt, w: number, h: number, z: number, seed: number) {
  if (!s.fine) return;
  const r = rng(seed);
  for (let i = 0; i < w * h * 0.8; i++) s.box((r() - 0.5) * (w - 0.7), 0.35 + r() * (h - 0.7), z, 0.4 + r() * 0.35, 0.24, 0.07, r() > 0.5 ? C.stoneLight : 0x969ba0, { bevel: 0.035 });
}
function battlements(s: Sculpt, w: number, y: number, d: number, z = 0) {
  const n = Math.round(w / 1.1);
  for (let i = 0; i < n; i++) for (const k of [-1, 1]) s.box(-w / 2 + (w * (i + 0.5)) / n, y, z + k * (d / 2 - 0.17), (w / n) * 0.58, 0.62, 0.34, C.stoneLight, { bevel: 0.05 });
}

/** One 6 m length of town wall with a walkway. Pieces join end to end along x. */
export function townWall(s: Sculpt) {
  s.box(0, 0, 0, 6, 3.6, 1.5, C.stone, { bevel: 0.02, taper: [1, 0.9], shade: [0.8, 1] });
  s.box(0, 3.55, 0, 6, 0.26, 1.85, C.stoneLight, { bevel: 0.04 });
  battlements(s, 6, 3.8, 1.85);
  courses(s, 6, 3.6, 0.73, 3); s.at(0, 0, 0, () => courses(s, 6, 3.6, 0.73, 5), { ry: Math.PI });
  s.grounded(1.4);
}

/** Round tower that joins lengths of wall. */
export function wallTower(s: Sculpt) {
  s.lathe(0, 0, 0, [[2, 0], [1.75, 0.6], [1.65, 5.4], [1.95, 5.9], [1.95, 6.2], [0, 6.2]], C.stone, { seg: 20, shade: [0.8, 1.05] });
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; s.at(0, 6.2, 0, () => s.box(0, 0, 1.78, 0.75, 0.66, 0.34, C.stoneLight, { bevel: 0.05 }), { ry: a }); }
  for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) s.at(0, 3.7, 0, () => { s.box(0, 0, 1.68, 0.5, 1.15, 0.1, C.stoneLight, { centre: true, bevel: 0.03 }); s.box(0, 0, 1.72, 0.2, 0.9, 0.1, lit(C.glass, Glow.window), { centre: true, bevel: 0.02 }); }, { ry: a + 0.4 });
  if (s.fine) { const r = rng(9); for (let i = 0; i < 34; i++) { const y = 0.8 + r() * 4.4; s.at(0, y, 0, () => s.box(0, 0, 1.72 - y * 0.018, 0.5, 0.24, 0.07, r() > 0.5 ? C.stoneLight : 0x969ba0, { bevel: 0.03 }), { ry: r() * Math.PI * 2 }); } }
  s.cyl(0, 6.2, 0, 0.06, 0.05, 3.3, C.woodDark, { seg: 7 });
  s.moving(Motion.flag, [0, 9.1, 0], () => s.cloth(9, 4, (u, v) => [0.05 + u * 1.5, 9.4 - v * 0.95 * (1 - u * 0.35) - u * 0.17, 0], accent()));
  s.grounded(1.6);
}

/** Gatehouse with an arch wide enough for a bus. */
export function townGate(s: Sculpt) {
  for (const k of [-1, 1]) s.at(k * 3.6, 0, 0, () => {
    s.box(0, 0, 0, 2.6, 6.6, 3.2, C.stone, { bevel: 0.05, taper: 0.95, shade: [0.8, 1.02] });
    s.box(0, 6.5, 0, 2.9, 0.3, 3.5, C.stoneLight, { bevel: 0.05 });
    battlements(s, 2.9, 6.78, 3.5);
    courses(s, 2.6, 6.4, 1.56, k > 0 ? 21 : 22);
    s.at(0, 0, 0, () => courses(s, 2.6, 6.4, 1.56, k > 0 ? 23 : 24), { ry: Math.PI });
    window(s, 0, 4.7, 1.56, 0.55, 1.05, { arch: true, sill: false });
    window(s, 0, 4.7, -1.56, 0.55, 1.05, { arch: true, sill: false }, Math.PI);
    if (s.mid) lantern(s, -k * 0.95, 2.7, 1.8);
  });
  // Arch.
  const arc: V2[] = [[2.4, 0], [2.4, 1.9], [-2.4, 1.9], [-2.4, 0]];
  for (let i = 0; i <= 10; i++) { const a = Math.PI - (i / 10) * Math.PI; arc.push([Math.cos(a) * 2.35, -1.55 + Math.sin(a) * 1.75]); }
  s.slab(0, 4.6, 0, arc, 2.6, C.stone, { bevel: 0.04 });
  s.box(0, 6.45, 0, 4.8, 0.28, 2.9, C.stoneLight, { bevel: 0.04 });
  battlements(s, 4.6, 6.7, 2.9);
  // Banner and raised portcullis.
  if (s.mid) { for (let i = 0; i < 8; i++) s.box(-1.75 + i * 0.5, 4.0 + Math.sin(((i + 0.5) / 8) * Math.PI) * 0.35, 0, 0.09, 0.7, 0.09, C.steelDark, { bevel: 0.02 }); }
  s.moving(Motion.flag, [0, 6.2, 1.4], () => s.cloth(4, 6, (u, v) => [(u - 0.5) * 1.5, 6.25 - v * 1.35 + (Math.abs(u - 0.5) * 2) * 0.3 * v, 1.42], accent()));
  s.grounded(1.6);
}

/** What is left of an old tower. */
export function ruin(s: Sculpt, v: number) {
  const r = rng(v * 31 + 5), n = 14;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, tall = 1.2 + 3.6 * Math.max(0, Math.cos(a + v)) ** 1.3 + r() * 0.8;
    if (i % n === 5 + (v % 3)) continue;
    const rows = Math.max(1, Math.round(tall / 0.62));
    for (let j = 0; j < rows; j++) s.at(0, j * 0.62, 0, () => s.box((r() - 0.5) * 0.06, 0, 2.05 + (r() - 0.5) * 0.08, 0.98, 0.63, 0.62, [C.stone, C.stoneLight, 0x969ba0][r.int(0, 2)], { bevel: 0.07 }), { ry: a + (j % 2) * 0.11 });
  }
  for (let i = 0; i < 9; i++) { const a = r() * 7, q = 2.4 + r() * 1.3; s.at(Math.sin(a) * q, 0, Math.cos(a) * q, () => s.box(0, -0.1, 0, 0.5 + r() * 0.5, 0.45, 0.5, C.stone, { bevel: 0.07 }), { ry: r() * 6, rz: (r() - 0.5) * 0.6 }); }
  s.blob(0, 0.02, 0, [1.8, 0.26, 1.8], C.grass, { seed: v, lumps: 0.08 });
  if (s.mid) for (let i = 0; i < 6; i++) { const a = -v + (r() - 0.5) * 1.6, y = 0.6 + r() * 2.6; s.blob(Math.sin(a) * 2.42, y, Math.cos(a) * 2.42, [0.42, 0.55, 0.22], i % 2 ? C.leafDark : C.leaf, { seed: i, detail: 1 }); }
  bush(s, 1.0, 0.1, 0.4, 0.5, v); s.grounded(1.2);
}

