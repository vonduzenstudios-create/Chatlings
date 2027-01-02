import { ARCADES } from '../../engine/sim/square';
import { C, darker, Glow, metal, primary, secondary, type Paint } from '../kit/paint';
import type { Sculpt, V2, V3 } from '../kit/sculpt';
import { bulbs } from './guildHouses';
import { awning, door, glass, lantern, ROOF, TRIM, window } from './parts';

/**
 * The arcades that close the circle of the town square in the south: one long low front of arches with shops in their shade and a terrace
 * on the roof, so that the town can still be seen over them from the sea. They are made of pieces that stand side by side on the curve.
 */

const GOLD = metal(C.gold, 0.75), GOLD_DARK = metal(darker(C.gold, 0.25), 0.6);
/** At night they are lit from below. */
const FACADE: Paint = { ...primary(), glow: Glow.flood }, STONE: Paint = { ...TRIM as object, glow: Glow.flood } as Paint;
/** One piece in its middle, and how far its front and its back are from there. */
const W = 2 * ARCADES.r * Math.tan(ARCADES.bay / 2) + 0.02, FRONT = 3.2, BACK = -3.2, DEEP = FRONT - BACK;
/** The shops are this far back. Before them is a covered walk. */
const SHOPS = 0.9;
const FLOOR = 4.9, EAVES = 7.7;
/** The tiles of the terrace, which is mostly seen from above. */
const TERRACE = 0xd69c78;

/** The outline of a wall with an arch through it: `half` is half as wide as the arch, and `top` its highest point. */
function archway(wide: number, high: number, half: number, top: number, steps: number): V2[] {
  const out: V2[] = [[-wide / 2, 0], [-wide / 2, high], [wide / 2, high], [wide / 2, 0], [half, 0]];
  for (let i = 0; i <= steps; i++) { const a = (i / steps) * Math.PI; out.push([Math.cos(a) * half, top - half + Math.sin(a) * half]); }
  out.push([-half, 0]);
  return out;
}

/** What both fronts have above the arches: a floor with windows, ledges with golden lines, and the railing of the terrace. */
function upper(s: Sculpt, z: number, face: 1 | -1, v: number) {
  s.at(0, 0, z, () => {
    for (const [y, out] of [[FLOOR, 0.3], [EAVES, 0.5]] as const) {
      s.box(0, y - 0.14, out / 2 - 0.05, W, 0.28, out, STONE, { bevel: 0.04 });
      if (s.mid) s.box(0, y - 0.24, 0.08, W, 0.09, 0.2, GOLD, { bevel: 0.015 });
    }
    for (const x of [-1.45, 0, 1.45]) window(s, x, FLOOR + 1.35, 0, 0.86, 1.75, { arch: true, panes: [2, 3], box: !x && v % 2 === 0 });
    // Posts where two pieces meet. Half of each is on this one.
    for (const k of [-1, 1]) {
      s.box(k * (W / 2 - 0.14), FLOOR + 0.12, 0.08, 0.28, EAVES - FLOOR - 0.28, 0.22, STONE, { bevel: 0.02 });
      s.box(k * (W / 2 - 0.16), EAVES + 0.12, 0.1, 0.32, 0.98, 0.42, STONE, { bevel: 0.03 });
      if (s.mid) s.box(k * (W / 2 - 0.16), EAVES - 0.62, 0.14, 0.32, 0.26, 0.26, GOLD, { bevel: 0.04 });
    }
    s.box(0, EAVES + 0.86, 0.1, W - 0.6, 0.13, 0.26, STONE, { bevel: 0.03 });
    if (s.mid) for (let i = 0, n = s.fine ? 11 : 6; i < n; i++) { const x = (i / (n - 1) - 0.5) * (W - 1.1); if (s.fine) s.lathe(x, EAVES + 0.12, 0.1, [[0.1, 0], [0.05, 0.12], [0.11, 0.34], [0.05, 0.62], [0.09, 0.76]], STONE, { seg: 7 }); else s.box(x, EAVES + 0.12, 0.1, 0.13, 0.76, 0.13, STONE, { bevel: 0 }); }
    // An urn on one of the posts.
    if (face > 0) s.lathe(W / 2 - 0.16, EAVES + 1.1, 0.1, [[0.17, 0], [0.08, 0.1], [0.3, 0.42], [0.27, 0.58], [0.1, 0.68], [0.05, 0.9], [0, 0.96]], GOLD, { seg: 10, smooth: true });
  }, { ry: face > 0 ? 0 : Math.PI });
}

/** A pillar on either side, shared with the neighbour. */
function pillars(s: Sculpt, z: number, face: 1 | -1) {
  for (const k of [-1, 1]) {
    s.box(k * (W / 2 - 0.24), 0, z + face * 0.1, 0.48, FLOOR - 0.3, 0.3, STONE, { bevel: 0.03 });
    if (!s.mid) continue;
    s.box(k * (W / 2 - 0.3), 0, z + face * 0.13, 0.6, 0.55, 0.42, C.stone, { bevel: 0.03 });
    s.box(k * (W / 2 - 0.28), 2.5, z + face * 0.13, 0.56, 0.18, 0.4, GOLD_DARK, { bevel: 0.04 });
  }
}

/** So that it fits on the curve: narrower in front than at the back. And so that nothing of one piece stands out of the next. */
const bend = (s: Sculpt) => s.warp((x, y, z) => [(Math.abs(x) > W / 2 ? Math.sign(x) * (W / 2) : x) * (1 - z / ARCADES.r), y, z]);

const STRIPES = [C.red, 0x2f7f86, 0xd99a2b, 0x4a7f4a];

/** What a shop sells stands outside, under the arch. */
function goods(s: Sculpt, v: number) {
  if (!s.mid) return;
  const z = SHOPS + 0.5;
  for (const k of [-1, 1]) s.at(k * 1.55, 0, z, () => {
    if (v === 0) {
      s.box(0, 0, 0, 0.9, 0.55, 0.5, C.wood, { bevel: 0.03 });
      for (let i = 0, n = s.fine ? 9 : 4; i < n; i++) s.ball(-0.34 + (i % 3) * 0.33, 0.6, -0.14 + Math.floor(i / 3) * 0.15, 0.12, [C.red, 0xe8a33a, 0x6fae4f][(i + (k > 0 ? 1 : 0)) % 3], { seg: 7 });
    } else if (v === 1) {
      for (const [x, y] of [[-0.22, 0], [0.24, 0], [0, 0.5]]) s.cyl(x, y, 0, 0.2, 0.17, 0.48, [C.wood, 0xb9643f, 0x3f7f86][Math.round(x * 4 + 1) % 3] ?? C.wood, { seg: 10, bevel: 0.03 });
    } else if (v === 2) {
      s.cyl(0, 0, 0, 0.34, 0.4, 0.5, C.wood, { seg: 10, bevel: 0.03 });
      for (let i = 0, n = s.fine ? 7 : 3; i < n; i++) s.ball(Math.sin(i * 2.4) * 0.22, 0.72 + (i % 2) * 0.14, Math.cos(i * 2.4) * 0.2, 0.17, [0xf06f8f, 0xf7d257, 0xffffff, 0x9a6fd0][i % 4], { seg: 7 });
    } else {
      s.box(0, 0, 0, 0.8, 0.9, 0.34, C.woodDark, { bevel: 0.03 });
      for (let i = 0; i < 3; i++) s.box(-0.24 + i * 0.24, 0.9, 0, 0.17, 0.3 + (i % 2) * 0.1, 0.24, [0x8f3b35, 0x3f5f73, 0xd9a441][i], { bevel: 0.02 });
    }
  });
}

/** An arch with a shop behind it. */
export function arcadeBay(s: Sculpt, v: number) {
  const steps = s.fine ? 14 : s.mid ? 8 : 4;
  // The shops, the floor above them, and the ground of the walk.
  s.box(0, 0, (SHOPS + BACK) / 2, W, FLOOR, SHOPS - BACK, FACADE, { bevel: 0, shade: [0.88, 1] });
  s.box(0, FLOOR - 0.5, (FRONT + BACK) / 2, W, EAVES - FLOOR + 0.5, DEEP, FACADE, { bevel: 0 });
  s.box(0, EAVES - 0.02, 0, W, 0.16, DEEP, TERRACE, { bevel: 0 });
  s.slab(0, 0, FRONT - 0.3, archway(W, FLOOR - 0.1, 1.95, 4.25, steps), 0.6, FACADE, { bevel: s.fine ? 0.03 : 0 });
  if (s.mid) {
    const rim: V3[] = Array.from({ length: steps + 1 }, (_, i) => { const a = (i / steps) * Math.PI; return [Math.cos(a) * 2.02, 2.3 + Math.sin(a) * 2.02, FRONT + 0.05]; });
    s.tube([[2.02, 0, FRONT + 0.05], ...rim, [-2.02, 0, FRONT + 0.05]], 0.1, STONE, { seg: 5 });
    s.slab(0, 4.28, FRONT + 0.1, [[-0.24, 0.34], [0.24, 0.34], [0.14, -0.3], [-0.14, -0.3]], 0.26, GOLD, { bevel: 0.03 });
    lantern(s, 0, 3.3, 2.1);
  }
  pillars(s, FRONT, 1);
  upper(s, FRONT, 1, v);
  // The shop: two wide windows with a door between them, or one on the side.
  const side = v % 2 ? 1.55 : 0;
  door(s, side, 0.05, SHOPS + 0.06, { w: 1.1, h: 2.3, arch: v === 2, paint: secondary(0.7), steps: 0, light: false });
  for (const x of side ? [-1.5, 0.05] : [-1.6, 1.6]) window(s, x, 1.5, SHOPS + 0.02, 1.3, 1.5, { panes: [3, 2], sill: true });
  awning(s, 0, 3.35, SHOPS, W - 0.9, 1.15, STRIPES[v], 0xfaf3e2);
  goods(s, v);
  // The back, which the gardens and the sea look at.
  pillars(s, BACK, -1);
  upper(s, BACK, -1, v + 1);
  for (const x of [-1.45, 1.45]) window(s, x, 2.2, BACK, 1.15, 2.1, { arch: true }, Math.PI);
  if (v === 1) door(s, 0, 0.05, BACK - 0.06, { w: 1, h: 2.1, steps: 0 }, Math.PI);
  // Something on the terrace: tables in the sun, or a trellis with leaves.
  if (s.mid && v === 3) for (const x of [-1.2, 1.2]) { s.cyl(x, EAVES + 0.14, 0, 0.05, 0.05, 2, C.woodDark, { seg: 6 }); s.cyl(x, EAVES + 2, 0, 1.05, 0.05, 0.42, x > 0 ? 0xfaf3e2 : C.red, { seg: 8 }); s.cyl(x, EAVES + 0.82, 0, 0.5, 0.5, 0.07, C.wood, { seg: 10 }); }
  if (v === 0) for (const k of [-1, 1]) s.blob(k * 1.3, EAVES + 0.55, 0.5, [0.75, 0.55, 0.6], C.leaf, { seed: k + 3 });
  bulbs(s, [[-W / 2, FLOOR + 0.18, FRONT + 0.3], [W / 2, FLOOR + 0.18, FRONT + 0.3]], 0.5);
  bend(s);
  s.grounded(1.4);
}

/** How wide and how high one can walk through the gate. */
const WAY = 1.9, HIGH = 4.3;
/** A tall arch through to the gardens, with a golden star over it. */
export function arcadeGate(s: Sculpt) {
  const steps = s.fine ? 14 : s.mid ? 8 : 4, top = EAVES + 0.9;
  s.slab(0, 0, 0, archway(W, EAVES, WAY, HIGH, steps), DEEP, FACADE, { bevel: 0 });
  s.box(0, EAVES - 0.02, 0, W, 0.16, DEEP, TERRACE, { bevel: 0 });
  for (const face of [1, -1] as const) {
    const z = face * FRONT;
    pillars(s, z, face);
    upper(s, z, face, 1);
    s.at(0, 0, z, () => {
      // A front of its own that stands out a little.
      s.slab(0, 0, 0.12, archway(W - 0.5, EAVES + 0.7, WAY + 0.02, HIGH, steps), 0.34, FACADE, { bevel: s.fine ? 0.03 : 0 });
      s.slab(0, EAVES + 0.66, 0.14, [[-W / 2 + 0.05, 0], [W / 2 - 0.05, 0], [0, 1.5]], 0.5, STONE, { bevel: 0.04 });
      if (!s.mid) return;
      const rim: V3[] = Array.from({ length: steps + 1 }, (_, i) => { const a = (i / steps) * Math.PI; return [Math.cos(a) * (WAY + 0.14), HIGH - WAY + Math.sin(a) * (WAY + 0.14), 0.32]; });
      s.tube([[WAY + 0.14, 0, 0.32], ...rim, [-WAY - 0.14, 0, 0.32]], 0.13, GOLD, { seg: 6 });
      s.slab(0, 5.9, 0.36, Array.from({ length: 10 }, (_, i): V2 => { const a = (i / 10) * Math.PI * 2, q = i % 2 ? 0.38 : 0.85; return [Math.sin(a) * q, Math.cos(a) * q]; }), 0.16, GOLD, { bevel: 0.04 });
      for (const k of [-1, 1]) lantern(s, k * 2.25, 2.9, 0.42);
    }, { ry: face > 0 ? 0 : Math.PI });
    bulbs(s, [[-W / 2 + 0.1, top, z + face * 0.45], [0, top + 1.5, z + face * 0.45], [W / 2 - 0.1, top, z + face * 0.45]], 0.42);
  }
  s.slab(0, EAVES + 0.66, 0, [[-W / 2 + 0.2, 0], [W / 2 - 0.2, 0], [0, 1.4]], DEEP, ROOF, { bevel: 0 });
  s.lathe(0, EAVES + 1.9, 0, [[0.4, 0], [0.2, 0.2], [0.55, 0.9], [0.48, 1.2], [0.2, 1.4], [0.1, 1.9], [0, 2]], GOLD, { seg: 12, smooth: true });
  bend(s);
  s.grounded(1.4);
}

/** The ends of the arcades: a round tower with a copper dome. */
export function arcadeTower(s: Sculpt) {
  const r = 3.55, top = 11.4, seg = 20;
  s.cyl(0, 0, 0, r, r, top, FACADE, { seg, bevel: 0 });
  s.box(0, 0, 0, 7.9, EAVES, 4.9, FACADE, { bevel: 0.04 });
  s.box(0, EAVES - 0.05, 0, 8.1, 0.28, 5.2, STONE, { bevel: 0.05 });
  // The ends, one of which looks at the way in.
  for (const k of [-1, 1]) for (const z of [-1.25, 1.25]) {
    window(s, k * 3.95, FLOOR + 1.35, z, 0.86, 1.75, { arch: true }, (k * Math.PI) / 2);
    window(s, k * 3.95, 2.2, z, 1.1, 2.1, { arch: true }, (k * Math.PI) / 2);
  }
  for (const k of [-1, 1]) s.box(k * 4.02, FLOOR - 0.14, 0, 0.3, 0.28, 5, STONE, { bevel: 0.04 });
  for (const [y, out] of [[0, 0.16], [FLOOR - 0.14, 0.24], [EAVES - 0.14, 0.24], [top - 0.1, 0.5]] as const) s.cyl(0, y, 0, r + out, r + out, y ? 0.3 : 0.6, y ? STONE : C.stone, { seg, bevel: 0.05 });
  if (s.mid) for (const y of [FLOOR - 0.24, EAVES - 0.24, top - 0.24]) s.cyl(0, y, 0, r + 0.14, r + 0.14, 0.1, GOLD, { seg, bevel: 0.015 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, [x, z] = [Math.sin(a), Math.cos(a)];
    window(s, x * (r - 0.03), FLOOR + 1.35, z * (r - 0.03), 1, 1.8, { arch: true }, a);
    window(s, x * (r - 0.03), EAVES + 1.9, z * (r - 0.03), 1.05, 2.3, { arch: true }, a);
    const b = a + Math.PI / 8;
    s.at(Math.sin(b) * r, 0, Math.cos(b) * r, () => {
      s.box(0, 0.5, 0, 0.42, top - 0.6, 0.3, STONE, { bevel: 0.03 });
      if (s.mid) for (const y of [FLOOR - 0.62, EAVES - 0.62, top - 0.66]) s.box(0, y, 0.05, 0.54, 0.34, 0.34, GOLD, { bevel: 0.05 });
    }, { ry: b });
    if (s.mid) s.lathe(Math.sin(b) * (r + 0.2), top + 0.2, Math.cos(b) * (r + 0.2), [[0.18, 0], [0.08, 0.1], [0.27, 0.4], [0.08, 0.62], [0, 0.95]], GOLD, { seg: 8, smooth: true });
  }
  // A café in the ground floor, open to the square.
  for (const face of [0, Math.PI]) s.at(0, 0, 0, () => {
    door(s, 0, 0.05, r + 0.08, { w: 1.6, h: 2.5, arch: true, double: true, paint: secondary(0.7), steps: 0 });
    awning(s, 0, 3.7, r - 0.1, 3, 1.3, secondary(1), 0xfaf3e2);
    for (const a of [-0.62, 0.62]) window(s, Math.sin(a) * (r - 0.03), 2.1, Math.cos(a) * (r - 0.03), 1.1, 2, { arch: true }, a);
  }, { ry: face });
  // The dome, with a lantern of glass on top.
  s.lathe(0, top + 0.18, 0, [[3.45, 0], [3.42, 0.5], [3.1, 1.5], [2.45, 2.45], [1.6, 3.1], [1, 3.35], [0, 3.35]], ROOF, { seg: 18, smooth: true });
  if (s.mid) for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2; s.tube(([[3.46, 0.1], [3.43, 0.55], [3.11, 1.55], [2.46, 2.5], [1.6, 3.16]] as V2[]).map(([q, y]): V3 => [Math.sin(a) * q, top + 0.18 + y, Math.cos(a) * q]), 0.08, GOLD, { seg: 5, smooth: s.fine ? 10 : 5 }); }
  s.cyl(0, top + 3.5, 0, 0.95, 0.95, 0.2, STONE, { seg: 12, bevel: 0.04 });
  s.cyl(0, top + 3.7, 0, 0.7, 0.7, 1.1, glass, { seg: 8, bevel: 0 });
  s.lathe(0, top + 4.8, 0, [[0.95, 0], [0.8, 0.3], [0.3, 0.75], [0.1, 0.95], [0.05, 1.7], [0, 1.72]], GOLD, { seg: 12, smooth: true });
  const rings = Array.from({ length: 25 }, (_, i): V3 => [Math.sin((i / 24) * Math.PI * 2) * (r + 0.52), top + 0.1, Math.cos((i / 24) * Math.PI * 2) * (r + 0.52)]);
  bulbs(s, rings, 0.55);
  s.grounded(1.4);
}
