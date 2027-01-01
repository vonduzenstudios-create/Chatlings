import { C, darker, Glow, lit, metal, primary, secondary, type Paint } from '../kit/paint';
import { Motion, type Sculpt, type V2, type V3 } from '../kit/sculpt';
import { door, gableRoof, glass, hipRoof, lantern, ROOF, TRIM, window } from './parts';

/**
 * The guild houses that stand shoulder to shoulder round the town square: narrow, tall, and each trying to outdo its
 * neighbours with gold. Two front doors in the ground floor, tall windows above, and a gable to show off with.
 */

const GOLD = metal(C.gold, 0.75), GOLD_DARK = metal(darker(C.gold, 0.25), 0.6);
/** At night they are lit from below. */
const FACADE: Paint = { ...primary(), glow: Glow.flood }, STONE: Paint = { ...TRIM as object, glow: Glow.flood } as Paint;
const W = 5.16, BACK = -3.4, FRONT = 2.95, DEEP = FRONT - BACK, MID = (FRONT + BACK) / 2;

/** A row of light bulbs along a line, for the nights. */
export function bulbs(s: Sculpt, line: readonly V3[], every: number, r = 0.055) {
  if (!s.mid) return;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(1, Math.round(long / (s.fine ? every : every * 2)));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t;
      if (s.fine) s.ball(x, y, z, r, lit(C.lampLight), { seg: 6 });
      else s.box(x, y, z, r * 2, r * 2, r * 2, lit(C.lampLight), { centre: true, bevel: 0 });
    }
  }
}

/** Something golden to stand on a gable: 0 is an urn, 1 a speech bubble, 2 a star. */
function finial(s: Sculpt, x: number, y: number, z: number, what: number, size = 1) {
  s.at(x, y, z, () => {
    s.box(0, 0, 0, 0.42, 0.18, 0.42, STONE, { bevel: 0.03 });
    if (what === 0) s.lathe(0, 0.16, 0, [[0.1, 0], [0.07, 0.1], [0.22, 0.34], [0.2, 0.48], [0.1, 0.56], [0.06, 0.74], [0, 0.82]], GOLD, { seg: 12, smooth: true });
    else if (what === 1) {
      s.cyl(0, 0.16, 0, 0.05, 0.05, 0.3, GOLD, { seg: 7 });
      s.ball(0, 0.78, 0, [0.44, 0.31, 0.16], GOLD, { seg: 14, pow: 3.4 });
      s.slab(0.12, 0.52, 0, [[-0.1, 0], [0.12, 0], [0.16, -0.22]], 0.13, GOLD, { bevel: 0.02 });
    } else {
      s.cyl(0, 0.16, 0, 0.05, 0.04, 0.26, GOLD, { seg: 7 });
      s.slab(0, 0.78, 0, Array.from({ length: 10 }, (_, i): V2 => { const a = (i / 10) * Math.PI * 2, q = i % 2 ? 0.17 : 0.4; return [Math.sin(a) * q, Math.cos(a) * q]; }), 0.14, GOLD, { bevel: 0.03 });
    }
  }, { s: size });
}

/** The ground floor: an arch over each door, a lamp between them, and the sign of the guild. */
function groundFloor(s: Sculpt, h: number) {
  for (const x of [-1.35, 1.35]) {
    door(s, x, 0.1, FRONT + 0.08, { w: 1.15, h: 2.35, arch: true, steps: 1, paint: secondary(0.62) });
    window(s, x, 2.95, FRONT + 0.06, 1.15, 0.5, { panes: [3, 1], sill: false });
  }
  window(s, 0, 1.45, FRONT + 0.06, 0.72, 1.7, { arch: true, sill: true });
  if (s.mid) lantern(s, 0, 2.95, FRONT + 0.3);
  for (const x of [-2.42, -0.64, 0.64, 2.42]) {
    s.box(x, 0, FRONT + 0.1, 0.3, h - 0.1, 0.3, STONE, { bevel: 0.03 });
    if (s.mid) s.box(x, 0, FRONT + 0.13, 0.38, 0.5, 0.36, C.stone, { bevel: 0.03 });
  }
  band(s, h);
}

/** A ledge right across the front, with a golden line under it. */
function band(s: Sculpt, y: number, deep = 0.44) {
  s.box(0, y - 0.16, FRONT + deep / 2 - 0.08, W, 0.24, deep, STONE, { bevel: 0.04 });
  if (s.mid) s.box(0, y - 0.25, FRONT + 0.1, W - 0.04, 0.09, 0.2, GOLD, { bevel: 0.015 });
}

/** One floor: three tall windows between pilasters with golden heads. */
function floor(s: Sculpt, y: number, h: number, o: { arch?: boolean; balcony?: boolean; box?: boolean }) {
  const tall = h - 1.15;
  for (const x of [-1.6, 0, 1.6]) window(s, x, y + 0.3 + tall / 2, FRONT, 0.98, tall, { arch: o.arch, hood: !o.arch, panes: [2, 3], box: o.box && !x });
  for (const x of [-2.42, -0.8, 0.8, 2.42]) {
    s.box(x, y + 0.08, FRONT + 0.06, 0.24, h - 0.36, 0.2, STONE, { bevel: 0.03 });
    if (!s.mid) continue;
    s.box(x, y + h - 0.56, FRONT + 0.09, 0.34, 0.24, 0.28, GOLD, { bevel: 0.05 });
  }
  if (o.balcony && s.mid) {
    s.box(0, y - 0.02, FRONT + 0.42, 2.5, 0.14, 0.72, STONE, { bevel: 0.03 });
    s.box(0, y + 0.72, FRONT + 0.74, 2.5, 0.08, 0.1, GOLD_DARK, { bevel: 0.02 });
    for (let i = 0, n = s.fine ? 13 : 7; i < n; i++) s.box(-1.2 + (i / (n - 1)) * 2.4, y + 0.1, FRONT + 0.74, 0.05, 0.64, 0.05, C.ink, { bevel: s.fine ? 0.01 : 0 });
  }
  if (s.fine && o.arch) for (const x of [-1.6, 0, 1.6]) s.ball(x, y + 0.3 + tall + 0.04, FRONT + 0.14, [0.12, 0.16, 0.08], GOLD, { seg: 8 });
  band(s, y + h);
}

/** Walls, and the plain back. */
function body(s: Sculpt, h: number, floors: readonly number[]) {
  s.box(0, 0, MID, W, h, DEEP, FACADE, { bevel: 0.03, shade: [0.9, 1] });
  s.box(0, 0, MID, W + 0.06, 0.4, DEEP + 0.1, C.stone, { bevel: 0.04 });
  for (const y of floors) for (const x of [-1.4, 1.4]) window(s, x, y + 1.35, BACK, 0.9, 1.35, {}, Math.PI);
  // At the end of a row the side can be seen as well.
  for (const k of [-1, 1]) for (const y of floors) for (const z of [-1.9, 0.6]) {
    s.box((k * W) / 2, y + 0.55, z, 0.1, 1.75, 1.15, STONE, { bevel: 0 });
    s.box((k * W) / 2, y + 0.65, z, 0.16, 1.55, 0.95, glass, { bevel: 0 });
  }
}

const roof = (s: Sculpt, y: number, rise: number) => s.at(0, 0, MID - 0.15, () => gableRoof(s, DEEP - 0.5, W - 0.1, y, rise, { over: 0.1, overEnd: 0 }), { ry: Math.PI / 2 });

/** With a stepped gable, a golden ball on every step. */
export function guildHouse1(s: Sculpt) {
  const levels = [3.6, 6.7, 9.5, 11.9], h = levels[3];
  body(s, h, levels.slice(0, 3));
  groundFloor(s, levels[0]);
  floor(s, levels[0], 3.1, { arch: true, balcony: true });
  floor(s, levels[1], 2.8, { box: true });
  floor(s, levels[2], 2.4, {});
  roof(s, h, 3.2);
  const steps = 4, rise = 0.84, step = (i: number) => (W / 2) * (1 - i / (steps + 0.35));
  s.at(0, h, FRONT - 0.14, () => {
    for (let i = 0; i < steps; i++) {
      const half = step(i);
      s.box(0, i * rise - 0.02, 0, half * 2, rise + 0.03, 0.42, FACADE, { bevel: 0.03 });
      s.box(0, (i + 1) * rise - 0.06, 0, half * 2 + 0.14, 0.14, 0.54, STONE, { bevel: 0.03 });
      if (s.mid) for (const k of [-1, 1]) { const x = k * (half - 0.2); s.cyl(x, (i + 1) * rise + 0.06, 0, 0.1, 0.06, 0.14, STONE, { seg: 7 }); s.ball(x, (i + 1) * rise + 0.32, 0, 0.15, GOLD, { seg: 9 }); }
    }
    window(s, 0, 1.15, 0.2, 0.9, 1.25, { arch: true });
    if (s.mid) { s.at(0, 2.5, 0.2, () => s.cyl(0, 0, 0, 0.36, 0.36, 0.1, GOLD, { seg: 18, bevel: 0.03 }), { rx: Math.PI / 2 }); }
    finial(s, 0, steps * rise + 0.04, 0, 1, 1.05);
  });
  for (const k of [-1, 1]) bulbs(s, Array.from({ length: steps }, (_, i) => [i, i + 1].map((up): V3 => [k * (step(i) + 0.04), h + up * rise + 0.02, FRONT + 0.16])).flat(), 0.42);
  bulbs(s, [[-W / 2 + 0.1, levels[0] + 0.14, FRONT + 0.34], [W / 2 - 0.1, levels[0] + 0.14, FRONT + 0.34]], 0.45);
  s.grounded(1.4);
}

/** With a gable of curls, like the front of a ship. */
export function guildHouse2(s: Sculpt) {
  const levels = [3.6, 7, 10, 12.6], h = levels[3];
  body(s, h, levels.slice(0, 3));
  groundFloor(s, levels[0]);
  floor(s, levels[0], 3.4, { arch: true });
  // A bay hangs out over the middle of the front.
  floor(s, levels[1], 3, { arch: true, balcony: true });
  floor(s, levels[2], 2.6, { box: true });
  roof(s, h, 2.7);
  const side: V2[] = [[2.55, 0], [2.56, 0.45], [2.3, 0.62], [1.95, 0.72], [1.72, 1], [1.66, 1.4], [1.72, 1.75], [1.42, 1.92], [1.12, 2.05], [0.98, 2.4], [0.96, 2.8]];
  const arch: V2[] = Array.from({ length: 7 }, (_, i) => { const a = (i / 6) * (Math.PI / 2); return [Math.cos(a) * 0.96, 2.8 + Math.sin(a) * 0.6]; });
  const half = [...side, ...arch.slice(1)], outline: V2[] = [...half, ...half.slice(0, -1).reverse().map(([x, y]): V2 => [-x, y])];
  s.at(0, h, FRONT - 0.14, () => {
    s.slab(0, 0, 0, outline, 0.4, FACADE, { bevel: 0.03 });
    for (const k of [-1, 1]) s.tube(half.map(([x, y]): V3 => [k * x, y, 0.06]), 0.11, STONE, { seg: 6, smooth: s.fine ? 30 : 14 });
    if (s.mid) for (const k of [-1, 1]) for (const [x, y, r] of [[2.2, 0.42, 0.2], [1.38, 1.62, 0.17]]) s.at(k * x, y, 0.2, () => s.cyl(0, 0, 0, r, r * 0.8, 0.12, GOLD, { seg: 14, bevel: 0.03 }), { rx: Math.PI / 2 });
    window(s, 0, 0.95, 0.2, 0.95, 1.3, { arch: true });
    // The mark of the guild, in a golden wreath.
    s.at(0, 2.45, 0.2, () => {
      s.cyl(0, 0, 0, 0.5, 0.5, 0.08, secondary(0.8), { seg: 20, bevel: 0.02 });
      if (s.mid) { s.tube(Array.from({ length: 18 }, (_, i): V3 => [Math.sin((i / 18) * Math.PI * 2) * 0.52, 0.08, Math.cos((i / 18) * Math.PI * 2) * 0.52]), 0.08, GOLD, { closed: true, seg: 6 }); s.ball(0, 0.1, 0, [0.24, 0.08, 0.24], GOLD, { seg: 10 }); }
    }, { rx: Math.PI / 2 });
    finial(s, 0, 3.38, 0, 2, 1.25);
    for (const k of [-1, 1]) finial(s, k * 2.36, 0.56, 0, 0, 0.9);
    for (const k of [-1, 1]) bulbs(s, half.map(([x, y]): V3 => [k * (x - 0.02), y, 0.24]), 0.42);
  });
  bulbs(s, [[-W / 2 + 0.1, levels[0] + 0.14, FRONT + 0.34], [W / 2 - 0.1, levels[0] + 0.14, FRONT + 0.34]], 0.45);
  s.grounded(1.4);
}

/** With a steep roof behind a railing of stone, two little towers and a round window. */
export function guildHouse3(s: Sculpt) {
  const levels = [3.6, 6.6, 9.3, 11.5], h = levels[3];
  body(s, h, levels.slice(0, 3));
  groundFloor(s, levels[0]);
  floor(s, levels[0], 3, { arch: true, box: false });
  floor(s, levels[1], 2.7, { box: true });
  floor(s, levels[2], 2.2, { arch: true });
  s.at(0, 0, MID, () => hipRoof(s, W - 0.5, DEEP - 0.7, h, 2.7, 0.34, { over: 0.1 }));
  s.at(0, h, FRONT - 0.1, () => {
    for (const k of [-1, 1]) {
      s.box(k * 2.16, 0, -0.2, 0.8, 1.5, 0.8, FACADE, { bevel: 0.04 });
      s.box(k * 2.16, 1.44, -0.2, 0.96, 0.14, 0.96, STONE, { bevel: 0.03 });
      s.cyl(k * 2.16, 1.56, -0.2, 0.52, 0.03, 1.35, ROOF, { seg: 8, bevel: 0.02 });
      s.ball(k * 2.16, 2.96, -0.2, 0.14, GOLD, { seg: 9 });
    }
    s.box(0, 0.66, 0, 3.6, 0.12, 0.3, STONE, { bevel: 0.03 });
    if (s.mid) for (let i = 0, n = s.fine ? 12 : 7; i < n; i++) s.cyl(-1.65 + (i / (n - 1)) * 3.3, 0, 0, 0.1, 0.07, 0.68, STONE, { seg: 7 });
    // The dormer in the middle, with a golden sun for a window.
    s.box(0, 0, -0.55, 1.9, 2.1, 1.2, FACADE, { bevel: 0.04 });
    window(s, 0, 1.15, 0.05, 1.05, 1.35, { arch: true });
    s.slab(0, 2.06, -0.45, [[-1.2, 0], [1.2, 0], [0, 0.95]], 1.3, STONE, { bevel: 0.04 });
    if (s.mid) s.at(0, 2.42, 0.21, () => s.cyl(0, 0, 0, 0.24, 0.2, 0.08, GOLD, { seg: 14, bevel: 0.02 }), { rx: Math.PI / 2 });
    finial(s, 0, 2.92, -0.4, 0, 1.15);
    bulbs(s, [[-1.15, 2.06, 0.24], [0, 2.98, 0.24], [1.15, 2.06, 0.24]], 0.34);
    bulbs(s, [[-1.8, 0.82, 0.16], [1.8, 0.82, 0.16]], 0.42);
  });
  if (s.mid) s.moving(Motion.flag, [0, levels[1] + 1.3, FRONT + 0.3], () => { for (const k of [-1, 1]) s.slab(k * 0.8, levels[1] + 2.1, FRONT + 0.34, [[-0.24, 0], [0.24, 0], [0.24, -1.7], [0, -1.95], [-0.24, -1.7]], 0.03, secondary(1), { bevel: 0.006 }); });
  bulbs(s, [[-W / 2 + 0.1, levels[0] + 0.14, FRONT + 0.34], [W / 2 - 0.1, levels[0] + 0.14, FRONT + 0.34]], 0.45);
  s.grounded(1.4);
}

/** Warm fronts in the colours of old plaster, no two next to each other alike. */
export const GUILD_WALLS = [0xf2cf86, 0xd97b5a, 0x9fc3a0, 0x8fb4d4, 0xf4e8cf, 0xc4574a, 0xe9b94e, 0xb79ac6, 0xf0b09a];
export const GUILD_ROOFS = [0x8f3b35, 0x3f5f73, 0x5b4a72, 0x3f6b57, 0x9a4f2c, 0x444b66];
