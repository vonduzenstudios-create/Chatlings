import { C, darker, Glow, lit, metal } from '../kit/paint';
import type { Sculpt, V2 } from '../kit/sculpt';
import { door, hipRoof, lantern, ROOF, TRIM, WALL, walls, window } from './parts';

/** What the town builds together, and what stands around while it does. */

/** A small hall with columns in front, tall windows and a gold open book over the door. */
export function library(s: Sculpt) {
  const w = 10, d = 4, h = 4.4, front = d / 2;
  s.box(0, 0, 0, w + 0.7, 0.35, d + 0.7, C.stoneLight, { bevel: 0.05 });
  s.at(0, 0.35, -0.1, () => {
    walls(s, w, h, d, WALL, { foot: 0.5 });
    for (const x of [-4, -2.55, 2.55, 4]) window(s, x, 2.35, front, 0.8, 2.5, { arch: true, panes: [2, 4] });
    for (const x of [-3.6, -1.2, 1.2, 3.6]) window(s, x, 2.35, -front, 0.9, 2.3, { arch: true, panes: [2, 4] }, Math.PI);
    for (const k of [-1, 1]) window(s, (k * w) / 2, 2.35, 0, 1, 2.3, { arch: true, panes: [2, 4] }, (k * Math.PI) / 2);
    door(s, 0, 0, front, { w: 1.5, h: 2.5, double: true, steps: 2, light: true });
    s.box(0, h, 0, w + 0.5, 0.28, d + 0.5, TRIM, { bevel: 0.05 });
    hipRoof(s, w, d, h + 0.24, 1.5, 0.42);
    // The lantern on the roof, where the light of late readers shows.
    s.box(0, h + 1.6, 0, 2.2, 0.9, 1.4, WALL, { bevel: 0.05 });
    for (const k of [0, Math.PI]) s.at(0, 0, 0, () => { for (const x of [-0.55, 0.55]) s.box(x, h + 1.8, 0.68, 0.7, 0.5, 0.08, lit(C.glass, Glow.window), { bevel: 0.02 }); }, { ry: k });
    hipRoof(s, 2.2, 1.4, h + 2.5, 0.6, 0.3, { over: 0.2 });
    s.ball(0, h + 3.35, 0, 0.16, metal(C.gold), { seg: 10 });
  });
  // The porch.
  s.at(0, 0.35, front + 0.25, () => {
    for (const x of [-1.55, 1.55]) {
      s.box(x, 0, 0, 0.5, 0.2, 0.5, C.stoneLight, { bevel: 0.04 });
      s.cyl(x, 0.2, 0, 0.19, 0.16, 2.9, C.stoneLight, { seg: 12 });
      s.box(x, 3.08, 0, 0.5, 0.18, 0.5, C.stoneLight, { bevel: 0.04 });
    }
    s.box(0, 3.24, 0, 3.9, 0.26, 0.62, TRIM, { bevel: 0.04 });
    s.slab(0, 3.5, 0, [[-1.95, 0], [1.95, 0], [0, 0.95]], 0.5, TRIM, { bevel: 0.05 });
    // A book, wide open.
    for (const k of [-1, 1]) s.at(0, 3.72, 0.3, () => s.box(k * 0.24, 0, 0, 0.46, 0.36, 0.08, metal(C.gold), { bevel: 0.03 }), { ry: k * 0.25 });
  });
  s.grounded(1);
}

/** One stretch of the footbridge, 5.5 m along z. Its deck is at height 0, and its legs go down through the water. */
export function bridgeSpan(s: Sculpt) {
  const L = 5.5, half = 1.25;
  for (const x of [-half, half]) {
    s.cyl(x, -4.6, 0, 0.17, 0.15, 5.7, C.woodDark, { seg: 8, shade: [0.6, 1.05] });
    s.box(x * 0.8, -0.38, 0, 0.2, 0.26, L, C.woodDark, { bevel: 0.03 });
    if (s.mid) {
      s.cyl(x, 1.08, 0, 0.19, 0.1, 0.12, C.cream, { seg: 8 });
      // Ropes hang between the posts of one stretch and the next.
      for (const side of [-1, 1]) for (const y of [0.98, 0.55]) s.tube([[x, y, 0], [x, y - 0.12, (side * L) / 4], [x, y - 0.16, (side * L) / 2]], 0.035, C.sand, { seg: 5 });
    }
  }
  if (s.mid) for (const k of [-1, 1]) s.tube([[-half, k > 0 ? -2.6 : -0.6, 0], [half, k > 0 ? -0.6 : -2.6, 0]], 0.08, C.woodDark, { seg: 5 });
  const n = s.fine ? 14 : s.mid ? 7 : 1;
  for (let i = 0; i < n; i++) s.box(0, -0.12, -L / 2 + (L / n) * (i + 0.5), half * 2 + 0.2 - ((i * 7) % 5) * 0.03, 0.12, (L / n) * (n > 1 ? 0.92 : 1), [C.wood, 0xb27c48, 0x9f6b3c, 0xb98452][(i * 5) % 4], { bevel: 0.02 });
}

/** From the sand up to the deck, under an arch with a gull on it. Towards +z. */
export function bridgeRamp(s: Sculpt) {
  const L = 3.2, up = 1;
  const slope = Math.atan2(up, L), long = Math.hypot(up, L), n = s.mid ? 9 : 1;
  s.at(0, -up / 2 - 0.04, 0, () => {
    for (const x of [-1, 1]) s.box(x, -0.3, 0, 0.18, 0.24, long, C.woodDark, { bevel: 0.03 });
    for (let i = 0; i < n; i++) s.box(0, -0.08, -long / 2 + (long / n) * (i + 0.5), 2.6, 0.1, (long / n) * 0.93, i % 2 ? C.wood : 0xb27c48, { bevel: 0.02 });
  }, { rx: -slope });
  for (const x of [-1.45, 1.45]) {
    s.box(x, -1.3, L / 2 - 0.2, 0.24, 4.5, 0.24, C.wood, { bevel: 0.04, shade: [0.8, 1] });
    if (s.mid) lantern(s, x, 1.9, L / 2 + 0.05);
  }
  s.box(0, 3, L / 2 - 0.2, 3.7, 0.26, 0.3, C.wood, { bevel: 0.05 });
  if (!s.mid) return;
  s.box(0, 2.42, L / 2 - 0.36, 1.9, 0.5, 0.1, C.woodDark, { bevel: 0.03 });
  s.at(0, 3.55, L / 2 - 0.2, () => {
    s.ball(0, 0, 0, [0.16, 0.17, 0.32], C.white, { seg: 10 });
    s.ball(0, 0.2, -0.24, 0.11, C.white, { seg: 9 });
    s.at(0, 0.19, -0.34, () => s.cyl(0, 0, 0, 0.035, 0.005, 0.16, C.yellow, { seg: 6 }), { rx: -Math.PI / 2 });
    for (const k of [-1, 1]) { s.ball(k * 0.15, 0.03, 0.06, [0.05, 0.1, 0.28], C.stone, { seg: 8 }); s.box(k * 0.06, -0.32, 0, 0.03, 0.2, 0.03, C.yellow); }
  });
}

/** The ground floor of the sky tower: thick stone, with a gate. */
export function skyTowerBase(s: Sculpt) {
  s.box(0, 0, 0, 10, 0.5, 10, C.stoneDark, { bevel: 0.08 });
  s.box(0, 0.5, 0, 9, 4, 9, C.stone, { bevel: 0.1, taper: 0.95, shade: [0.84, 1.03] });
  s.box(0, 4.5, 0, 9.3, 0.5, 9.3, C.stoneLight, { bevel: 0.08 });
  if (s.mid) for (const x of [-1, 1]) for (const z of [-1, 1]) s.box(x * 4.3, 0.5, z * 4.3, 1.1, 4.1, 1.1, C.stoneLight, { bevel: 0.08, taper: 0.9 });
  for (let i = 0; i < 4; i++) s.at(0, 0, 0, () => {
    if (!i) door(s, 0, 0.5, 4.42, { w: 2.2, h: 3, arch: true, double: true, steps: 2, light: true });
    for (const x of i ? [-2.4, 0, 2.4] : [-2.7, 2.7]) window(s, x, 2.6, 4.42, 0.8, 1.5, { arch: true });
  }, { ry: (i * Math.PI) / 2 });
  s.grounded(1.2);
}

/** One of the floors above it. Three kinds, so that the tower looks as if everybody had a say in it. */
export function skyTowerFloor(s: Sculpt, kind: number) {
  const w = 7.8, h = 3.1;
  s.box(0, 0, 0, w, h, w, WALL, { bevel: 0.06, shade: [0.9, 1.02] });
  s.box(0, h, 0, w + 0.7, 0.3, w + 0.7, TRIM, { bevel: 0.06 });
  if (s.mid) for (const x of [-1, 1]) for (const z of [-1, 1]) s.box(x * (w / 2 - 0.12), 0, z * (w / 2 - 0.12), 0.42, h, 0.42, ROOF, { bevel: 0.05 });
  for (let i = 0; i < 4; i++) s.at(0, 0, 0, () => {
    const z = w / 2;
    if (kind === 0) for (const x of [-2.4, -0.8, 0.8, 2.4]) window(s, x, 1.6, z, 0.95, 1.7, { arch: true });
    if (kind === 1) {
      for (const x of [-2.3, 2.3]) window(s, x, 1.6, z, 1.2, 1.4, { shutters: true, box: true });
      // A balcony.
      s.box(0, 0.25, z + 0.45, 2.4, 0.14, 1, C.woodDark, { bevel: 0.03 });
      if (s.mid) { s.box(0, 1.1, z + 0.9, 2.4, 0.1, 0.1, C.woodDark, { bevel: 0.02 }); for (let k = 0; k < 7; k++) s.box(-1.15 + k * 0.383, 0.35, z + 0.9, 0.07, 0.8, 0.07, C.woodDark, { bevel: 0.01 }); }
      window(s, 0, 1.45, z, 1.1, 2, { arch: true, sill: false });
    }
    if (kind === 2) {
      window(s, 0, 1.6, z, 2.1, 2.1, { panes: [4, 4] });
      for (const x of [-2.7, 2.7]) { window(s, x, 1.6, z, 0.7, 0.7); if (s.mid) s.slab(x, 2.3, z + 0.08, [[-0.45, 0], [0.45, 0], [0, 0.5]] as V2[], 0.12, ROOF, { bevel: 0.03 }); }
    }
  }, { ry: (i * Math.PI) / 2 });
}

/** What always stands on the highest floor: a deck of planks with a wooden crane, and a flag. */
export function skyTowerTop(s: Sculpt) {
  s.box(0, 0, 0, 7, 0.18, 7, C.woodLight, { bevel: 0.03 });
  if (s.mid) for (const x of [-1, 1]) { for (const z of [-3.2, 0, 3.2]) s.box(x * 3.3, 0.18, z, 0.12, 1, 0.12, C.wood, { bevel: 0.02 }); s.box(x * 3.3, 1.05, 0, 0.1, 0.1, 6.6, C.wood, { bevel: 0.02 }); }
  s.box(-1.2, 0.18, -1, 0.42, 4.4, 0.42, C.wood, { bevel: 0.05, shade: [0.85, 1] });
  s.at(-1.2, 3.8, -1, () => {
    s.box(1.9, 0, 0, 5.6, 0.3, 0.3, C.woodDark, { bevel: 0.05 });
    s.tube([[0, -1.6, 0], [1.6, 0, 0]], 0.1, C.woodDark, { seg: 6 });
    s.box(-0.8, -0.35, 0, 0.7, 0.8, 0.7, C.stone, { bevel: 0.06 });
    s.cyl(4.3, -2.1, 0, 0.03, 0.03, 2.1, C.sand, { seg: 5 });
    s.box(4.3, -2.6, 0, 0.8, 0.5, 0.6, C.stoneLight, { bevel: 0.05 });
  }, { ry: 0.5 });
  s.at(2.2, 0.18, 1.8, () => { for (let i = 0; i < (s.mid ? 5 : 1); i++) s.box(0, i * 0.17, (i % 2) * 0.1, 1.9, 0.15, 0.9, i % 2 ? C.wood : C.woodLight, { bevel: 0.02 }); });
  s.cyl(2.6, 0.18, -2.4, 0.06, 0.05, 3.6, C.woodLight, { seg: 7 });
  s.slab(2.6 + 0.72, 2.75, -2.4, [[-0.7, 0], [0.7, 0.2], [0.35, 0.5], [0.7, 0.8], [-0.7, 1]] as V2[], 0.05, C.red, { bevel: 0.01 });
}

/** One bay of scaffolding, 2.4 m wide and one storey high. They stack. */
export function scaffold(s: Sculpt) {
  for (const x of [-1.15, 1.15]) for (const z of [-0.4, 0.4]) s.cyl(x, 0, z, 0.055, 0.055, 2.05, C.woodLight, { seg: 6 });
  for (const z of [-0.2, 0.2]) s.box(0, 1.85, z, 2.44, 0.08, 0.37, z > 0 ? C.wood : 0xb27c48, { bevel: 0.015 });
  if (!s.mid) return;
  s.box(0, 1.76, 0.4, 2.4, 0.08, 0.08, C.woodLight, { bevel: 0.01 });
  s.tube([[-1.15, 0.1, 0.42], [1.15, 1.75, 0.42]], 0.04, C.woodLight, { seg: 5 });
}

/** A plank on two legs, to hammer at. */
export function trestle(s: Sculpt) {
  for (const x of [-0.55, 0.55]) for (const k of [-1, 1]) s.tube([[x, 0, k * 0.26], [x, 0.72, k * 0.05]], 0.045, C.woodDark, { seg: 5 });
  for (const [z, c] of [[-0.13, C.woodLight], [0.13, 0xe0b27a]] as const) s.box(0, 0.72, z, 1.7, 0.09, 0.25, c, { bevel: 0.015 });
  if (s.fine) { s.box(0.5, 0.81, 0.1, 0.28, 0.05, 0.09, metal(C.steel), { bevel: 0.01 }); for (let i = 0; i < 3; i++) s.cyl(-0.4 + i * 0.12, 0.81, -0.1, 0.012, 0.018, 0.06, metal(C.steelDark), { seg: 5 }); }
}

/** Square blocks, waiting to be used. */
export function stoneBlocks(s: Sculpt) {
  for (const [x, y, z, t] of [[-0.45, 0, 0, 0.05], [0.42, 0, 0.1, -0.1], [-0.05, 0.42, 0.03, 0.2], [0.35, 0, -0.75, 0.3]] as const) s.at(x, y, z, () => s.box(0, 0, 0, 0.8, 0.42, 0.55, y ? C.stoneLight : C.stone, { bevel: 0.04 }), { ry: t });
}

/** Where the names of the builders go. The view writes them on its bronze face, 2 m wide and 1.4 m high, with its middle at a height of 1.35 m. */
export function plaque(s: Sculpt) {
  s.box(0, 0, 0, 2.7, 0.3, 0.75, C.stoneDark, { bevel: 0.05 });
  s.box(0, 0.3, 0, 2.4, 1.85, 0.34, C.stone, { bevel: 0.06, shade: [0.9, 1.03] });
  s.box(0, 0.58, 0.17, 2.14, 1.54, 0.06, metal(darker(C.brass, 0.25), 0.6), { bevel: 0.02 });
}
