import { crossed } from './arena';
import { COLOSSEUM as K } from '../catalogue';
import { C, darker, Glow, lit, metal, pulse, type Paint } from '../kit/paint';
import { rng } from '../kit/rng';
import { Motion, type Sculpt, type V2 } from '../kit/sculpt';

/** The colosseum on the arena island: a ring made of 48 pieces, the giants in front of it, and what stands on its floor. */

const STONE = 0xdcc79c, PALE = 0xeedfbd, DARK = 0xb39a72, SHADE = 0x6e5a45, CRIMSON = 0xb8322f, TEAL = 0x2f8f93;
/** The inside of an arch: dark by day, and lit from within at night. */
const HOLLOW: Paint = lit(0x4b3a2e, Glow.window);
const GOLD = metal(C.gold, 0.7), BRONZE = metal(0xb98a4a, 0.65);
const ARC = (Math.PI * 2) / K.bays;
const { lower, upper, terrace: TOP, colonnade, facade } = K;
const LOWER_END = lower.r + lower.rows * lower.deep, LOWER_TOP = lower.y + lower.rows * lower.rise;
const UPPER_END = upper.r + upper.rows * upper.deep;

/** Something turned round the middle of the ring. Profiles go from the outside in, so that they face up and inwards. */
const ring = (s: Sculpt, profile: V2[], paint: Paint, seg = 4, part = 1, middle = 0) =>
  s.lathe(0, 0, K.origin, profile, paint, { seg, arc: ARC * part, from: Math.PI - (ARC * part) / 2 + middle * ARC });

/** Work at a place on the ring: `along` in bays from the middle of this one. In `fn`, -z is outwards and z = -r. */
const round = (s: Sculpt, along: number, fn: () => void) => s.at(0, 0, K.origin, fn, { ry: -along * ARC });

/** The steps of a stand, from the back row to the front. */
function steps(s: Sculpt, { r, y, rows, rise, deep }: { r: number; y: number; rows: number; rise: number; deep: number }) {
  if (s.lod === 2) { ring(s, [[r + rows * deep, y + (rows - 1) * rise], [r, y]], STONE, 2); return; }
  // Seats and the edge of each step in two tones, so that the rows show from far away.
  for (let i = rows - 1; i >= 0; i--) {
    const front = r + i * deep, top = y + i * rise;
    ring(s, [[front + deep, top], [front, top]], i % 2 ? STONE : 0xd2bb8d, 3);
    ring(s, [[front, top], [front, top - rise]], DARK, 3);
  }
}

/** A row of arches: `n` across the bay, standing at radius r. */
function arches(s: Sculpt, r: number, y: number, h: number, n: number, o: { hollow?: Paint | null; only?: number[]; deep?: number; stone?: number; columns?: boolean }) {
  const wide = (2 * Math.sin(ARC / 2) * r) / n + 0.05, pier = wide * 0.2, half = wide / 2 - pier, spring = h - half - h * 0.17, deep = o.deep ?? 1.6, stone = o.stone ?? STONE;
  for (let i = 0; i < n; i++) {
    if (o.only && !o.only.includes(i)) continue;
    round(s, (i + 0.5) / n - 0.5, () => {
      const outline: V2[] = [[-wide / 2, h], [-wide / 2, 0], [-half, 0], [-half, spring]];
      const bits = s.lod === 0 ? 7 : 4;
      for (let k = 1; k < bits; k++) outline.push([-Math.cos((k / bits) * Math.PI) * half, spring + Math.sin((k / bits) * Math.PI) * half]);
      outline.push([half, spring], [half, 0], [wide / 2, 0], [wide / 2, h]);
      s.slab(0, y, -r + deep / 2, outline, deep, stone, { bevel: 0 });
      if (o.hollow) s.box(0, y, -r + deep + 0.2, wide, h, 0.3, o.hollow, { bevel: 0 });
      if (o.columns !== false) {
        s.cyl(-wide / 2, y, -r - 0.1, 0.55, 0.45, h - 0.5, PALE, { seg: 7, bevel: 0 });
        s.box(-wide / 2, y + h - 0.75, -r - 0.1, 1.5, 0.5, 1.4, PALE, { bevel: 0.06 });
      }
    });
  }
}

/** A long pennant in the middle of the bay, hanging on something at radius r and facing inwards (1) or outwards (-1). */
function banner(s: Sculpt, along: number, r: number, top: number, wide: number, long: number, color: number, way: 1 | -1) {
  round(s, along, () => {
    s.box(0, top, -r, wide + 0.7, 0.22, 0.22, GOLD, { bevel: 0.05 });
    s.moving(Motion.flag, [0, top, -r], () => {
      s.cloth(3, 5, (u, v) => [(u - 0.5) * wide, top - v * long * (1 - 0.16 * (v === 1 ? 1 - Math.abs(u - 0.5) * 2 : 0)), -r + way * 0.15], color);
      s.cloth(1, 1, (u, v) => [(u - 0.5) * wide * 0.34, top - long * (0.25 + v * 0.3), -r + way * 0.3], GOLD);
    });
  });
}

/** Everything up to the terrace, which is the same in every bay but the gates. */
function stands(s: Sculpt) {
  // The wall round the floor, with a frieze.
  ring(s, [[K.wall.r + 1.3, K.wall.h], [K.wall.r, K.wall.h], [K.wall.r, 3.7]], PALE);
  ring(s, [[K.wall.r + 0.15, 3.7], [K.wall.r + 0.15, 0.9]], CRIMSON);
  ring(s, [[K.wall.r + 0.15, 0.9], [K.wall.r - 0.1, 0.9], [K.wall.r - 0.1, -1.5]], DARK);
  if (s.mid) for (let i = 0; i < 5; i++) round(s, (i + 0.5) / 5 - 0.5, () => {
    s.box(-1.33, 0.8, -K.wall.r - 0.1, 0.7, 3, 0.5, PALE, { bevel: 0.05 });
    // Weapons on the wall, all the way round.
    s.at(0, 2.3, -K.wall.r + 0.12, () => crossed(s, i % 2 ? 0 : 1, i % 2 ? GOLD : BRONZE));
  });
  steps(s, lower);
  // The walk between the two, and the wall behind it with its doors.
  ring(s, [[upper.r, LOWER_TOP - lower.rise + 0.02], [LOWER_END, LOWER_TOP - lower.rise + 0.02]], DARK);
  ring(s, [[upper.r, upper.y + 0.55], [upper.r - 0.5, upper.y + 0.55], [upper.r - 0.5, upper.y - 0.7], [upper.r, upper.y - 0.7], [upper.r, LOWER_TOP - 1]], PALE);
  if (s.mid) for (const along of [-0.25, 0.25]) round(s, along, () => s.slab(0, LOWER_TOP - lower.rise, -upper.r + 0.05, [[-1.1, 0], [1.1, 0], [1.1, 1.9], [0.7, 2.7], [0, 3], [-0.7, 2.7], [-1.1, 1.9]], 0.2, HOLLOW, { bevel: 0 }));
  steps(s, upper);
  ring(s, [[facade.r - 1, TOP], [UPPER_END, TOP], [UPPER_END, TOP - 1.5]], DARK);
}

/** The outside, storey by storey. Each has a ledge on top. */
const STOREYS = [{ y: 0, h: 12.4 }, { y: 13, h: 10.6 }, { y: 24.2, h: 9.8 }];
const ledge = (s: Sculpt, y: number) => s.lathe(0, 0, K.origin, [[facade.r - 1.8, y], [facade.r + 0.9, y], [facade.r + 0.9, y + 0.6], [facade.r - 1.8, y + 0.6]], PALE, { seg: 4, arc: ARC, from: Math.PI - ARC / 2 });

export function bay(s: Sculpt) {
  stands(s);
  for (const { y, h } of STOREYS) {
    arches(s, facade.r, y, h, 3, { hollow: HOLLOW });
    ledge(s, y + h);
  }
  // The top storey is a wall with small windows and gilded shields.
  ring(s, [[facade.r - 2, facade.h], [facade.r - 2, TOP]], STONE);
  s.lathe(0, 0, K.origin, [[facade.r - 0.2, 34.6], [facade.r - 0.2, facade.h], [facade.r - 2, facade.h]], STONE, { seg: 4, arc: ARC, from: Math.PI - ARC / 2 });
  s.lathe(0, 0, K.origin, [[facade.r + 0.9, facade.h - 1.2], [facade.r + 0.9, facade.h], [facade.r - 2.6, facade.h], [facade.r - 2.6, facade.h - 1.2]], PALE, { seg: 4, arc: ARC, from: Math.PI - ARC / 2 });
  if (s.mid) for (let i = 0; i < 3; i++) round(s, i / 3 - 1 / 3, () => {
    s.at(0, 38.6, -facade.r - 0.1, () => s.cyl(0, 0, 0, 1.5, 1.1, 0.4, i === 1 ? GOLD : BRONZE, { seg: 12 }), { rx: -Math.PI / 2 });
    s.box(3.12, 34.8, -facade.r - 0.1, 0.8, 8, 0.6, PALE, { bevel: 0.05 });
  });
  // The colonnade over the upper rows, and its roof.
  arches(s, colonnade.r + 1.2, TOP, colonnade.h, 3, { hollow: null, deep: 1.2, stone: PALE, columns: false });
  ring(s, [[facade.r - 1.5, TOP + colonnade.h + 0.8], [colonnade.r - 0.9, TOP + colonnade.h + 0.2], [colonnade.r - 0.9, TOP + colonnade.h - 0.8]], CRIMSON);
  // The sail that keeps the sun off, on two booms.
  const from = colonnade.r - 0.4, to = colonnade.r - 11.5, high = TOP + colonnade.h - 0.3;
  for (const side of [-1, 1]) round(s, side * 0.47, () => s.tube([[0, high + 0.2, -from], [0, high - 1.1, -to + 0.6]], [0.17, 0.1], C.woodDark, { seg: 5 }));
  s.moving(Motion.flag, [0, high, K.origin - from], () => {
    for (let i = 0; i < 4; i++) {
      const at = (u: number, v: number) => {
        const a = ((i + u) / 4 - 0.5) * 0.94, r = from + (to - from) * v, sag = Math.sin((a / 0.94 + 0.5) * Math.PI) * Math.sin(v * Math.PI * 0.8) * 1.1;
        return [Math.sin(a * ARC) * r, high - 1.2 * v - sag, K.origin - Math.cos(a * ARC) * r] as const;
      };
      s.cloth(1, 4, at, i % 2 ? CRIMSON : C.cream, { back: i % 2 ? darker(CRIMSON, 0.2) : 0xd8c8a4 });
    }
  });
  banner(s, 0, facade.r + 1.1, 33.6, 3.4, 13, CRIMSON, -1);
  // The ends, for where the next bay is lower.
  for (const side of [-1, 1]) round(s, side * 0.5, () => s.box(0, TOP, -(colonnade.r + facade.r) / 2, 0.5, facade.h - TOP - 0.2, facade.r - colonnade.r - 1, DARK, { bevel: 0 }));
}

export function ruinBay(s: Sculpt, v: number) {
  const r = rng(v * 31 + 7);
  stands(s);
  arches(s, facade.r, STOREYS[0].y, STOREYS[0].h, 3, { hollow: HOLLOW });
  ledge(s, STOREYS[0].h);
  arches(s, facade.r, STOREYS[1].y, STOREYS[1].h, 3, { hollow: HOLLOW });
  ledge(s, STOREYS[1].y + STOREYS[1].h);
  ring(s, [[facade.r - 1.7, TOP], [facade.r - 1.7, 12]], STONE);
  // What is left of the third storey: open arches with the sky behind them, or only stumps.
  arches(s, facade.r, STOREYS[2].y, STOREYS[2].h, 3, { hollow: null, only: [[0], [1, 2], []][v] });
  for (let i = 0; i < 7; i++) round(s, (i + 0.5) / 7 - 0.5, () => {
    const h = 0.8 + r() * (i % 3 ? 2 : 4.6);
    s.box((r() - 0.5) * 0.5, STOREYS[2].y - 0.2, -facade.r + 1, 2.2, h, 1.8, r() < 0.5 ? STONE : DARK, { bevel: 0.2, lean: [(r() - 0.5) * 0.6, 0.2] });
  });
  if (s.mid) for (let i = 0; i < 6; i++) round(s, r() - 0.5, () => s.blob(0, TOP + 0.3, -(UPPER_END + 1.5 + r() * 6), [0.6 + r(), 0.5 + r() * 0.8, 0.6 + r()], r() < 0.6 ? STONE : DARK, { facet: true, seed: i, detail: 1 }));
  // Green has taken over the terrace.
  for (let i = 0; i < 3; i++) round(s, (i + 0.5) / 3 - 0.5 + (r() - 0.5) * 0.2, () => {
    const out = facade.r + 0.5, w = 1.2 + r() * 1.2, long = 4 + r() * 7;
    s.moving(Motion.sway, [0, 0, 0], () => s.blob(0, TOP + 0.2, -(facade.r - 2.2), [w * 1.3, 1.1, 1.5], C.leafDark, { seed: i + v * 3, detail: 1 }));
    s.blob(0, TOP - 1.4 - long / 2, -out - 0.3, [w * 0.8, long / 2, 0.5], i % 2 ? C.leaf : C.leafDark, { seed: i, detail: 1 });
  });
}

/** A way in, under a triumphal arch. The other bays leave no gap, so this one is a little wider than they are. */
export function gateBay(s: Sculpt) {
  const HALF = 4.4, HIGH = 8.6, half = Math.sin(ARC / 2);
  steps(s, upper);
  ring(s, [[facade.r - 1, TOP], [UPPER_END, TOP], [UPPER_END, TOP - 1.5]], DARK);
  ring(s, [[upper.r, upper.y + 0.55], [upper.r - 0.5, upper.y + 0.55], [upper.r - 0.5, upper.y - 0.7], [upper.r, upper.y - 0.7], [upper.r, 10]], PALE);
  // Both sides of the passage, its roof, and its floor.
  for (const k of [-1, 1]) {
    const from = K.wall.r - 1.2, to = facade.r;
    const w0 = half * from - HALF + 0.6, w1 = half * to - HALF + 0.4;
    s.at(k * (HALF + w0 / 2), -1.5, K.origin - from, () => s.box(0, 0, -(to - from) / 2, w0, 14, to - from, STONE, { bevel: 0.15 }));
    s.at(k * (HALF + w1 / 2), -1.5, K.origin - to + 7, () => s.box(0, 0, 0, w1, 27, 14, STONE, { bevel: 0.15 }));
    // Towers with a fire on top, on either side of the gate.
    s.at(k * (HALF + 1.6), 0, K.origin - K.wall.r + 1.4, () => {
      s.box(0, -1.5, 0, 3.6, 17, 3.4, PALE, { bevel: 0.2, taper: 0.92 });
      s.box(0, 15.2, 0, 4.2, 0.8, 4, DARK, { bevel: 0.12 });
      if (s.mid) for (const y of [4, 8.5]) s.at(0, y, 1.75, () => s.cyl(0, 0, 0, 1.05, 0.8, 0.35, GOLD, { seg: 12 }), { rx: Math.PI / 2 });
      flames(s, 16, 1.25);
    });
  }
  s.box(0, HIGH, K.origin - (K.wall.r + facade.r) / 2, HALF * 2 + 1, 1.4, facade.r - K.wall.r - 1, DARK, { bevel: 0.05 });
  s.box(0, -0.6, K.origin - (K.wall.r + facade.r) / 2, HALF * 2, 0.62, facade.r - K.wall.r + 8, SHADE, { bevel: 0 });
  // The arch towards the floor, and a box for the guests of honour above it.
  const opening = (w: number, h: number, over: number, side: number): V2[] => {
    const out: V2[] = [[-w - side, h + over], [-w - side, 0], [-w, 0], [-w, h - w]];
    for (let k = 1; k < 8; k++) out.push([-Math.cos((k / 8) * Math.PI) * w, h - w + Math.sin((k / 8) * Math.PI) * w]);
    out.push([w, h - w], [w, 0], [w + side, 0], [w + side, h + over]);
    return out;
  };
  s.slab(0, 0, K.origin - K.wall.r, opening(HALF, HIGH + 0.8, 3, 1.4), 2, PALE, { bevel: 0.08 });
  s.box(0, HIGH + 3.8, K.origin - 110.5, 13.6, 0.8, 19, STONE, { bevel: 0.1 });
  s.box(0, HIGH + 4.6, K.origin - 101.6, 10, 1.1, 0.5, GOLD, { bevel: 0.08 });
  s.cloth(6, 3, (u, v) => [(u - 0.5) * 9.6, HIGH + 5.2 - v * 3 - Math.sin(u * Math.PI * 3) ** 2 * 0.7 * v, K.origin - 101.2], CRIMSON);
  // A portcullis, drawn up halfway.
  const iron = metal(0x4b4f58, 0.5);
  for (let i = 0; i < 9; i++) s.box((i - 4) * 1, 3.4, K.origin - 104.5, 0.2, 6, 0.2, iron, { bevel: 0.03 });
  for (const y of [4.2, 5.8, 7.4]) s.box(0, y, K.origin - 104.5, HALF * 2, 0.2, 0.26, iron, { bevel: 0.03 });
  // The triumphal arch outside.
  s.at(0, 0, K.origin - facade.r - 2, () => {
    s.slab(0, 0, 0, opening(6, 17, 13, 5.6), 6, STONE, { bevel: 0.15 });
    s.slab(0, 0, -3.1, opening(6.1, 17.1, 0.9, 0.9), 0.6, PALE, { bevel: 0.08 });
    for (const k of [-1, 1]) for (const x of [7.4, 10.6]) {
      s.box(k * x, 0, -3.9, 2, 2.6, 2, PALE, { bevel: 0.1 });
      s.cyl(k * x, 2.6, -3.9, 0.75, 0.62, 20, PALE, { seg: 10 });
      s.box(k * x, 22.4, -3.9, 2, 0.9, 2, GOLD, { bevel: 0.1 });
    }
    for (const [y, h, w] of [[23.3, 1.4, 25.4], [29.6, 1.2, 25]] as const) s.box(0, y, -0.8, w, h, 9.4, PALE, { bevel: 0.15 });
    s.box(0, 24.7, -4.1, 15, 4.9, 0.6, CRIMSON, { bevel: 0.05 });
    // Letters that nobody can read from down there.
    if (s.mid) for (let i = 0; i < 9; i++) s.box((i - 4) * 1.5, 26, -4.45, i % 3 ? 0.8 : 0.35, 2.3, 0.2, GOLD, { bevel: 0.03 });
    for (let i = 0; i < 3; i++) s.box(0, 30.8 + i * 1.6, 0, 21 - i * 4.4, 1.6, 7 - i, STONE, { bevel: 0.12 });
    // A golden sun with a sword through it.
    s.at(0, 45, 0, () => {
      s.at(0, 0, 0, () => { s.cyl(0, -0.6, 0, 5, 5, 1.2, GOLD, { seg: 28 }); s.cyl(0, -0.8, 0, 3.7, 3.7, 1.6, metal(0xd89b2c, 0.7), { seg: 24 }); }, { rx: Math.PI / 2 });
      for (let i = 0; i < 12; i++) s.at(0, 0, 0, () => s.slab(0, 5.1, 0, [[-1, 0], [1, 0], [0, i % 2 ? 2 : 3.4]], 0.7, GOLD, { bevel: 0.1 }), { rz: (i / 12) * Math.PI * 2 });
      s.slab(0, -9, 0, [[-0.7, 2], [0.7, 2], [0.8, 13], [-0.8, 13]], 2.2, metal(C.steel, 0.9), { bevel: 0.25 });
      s.box(0, 3.6, 0, 5, 0.9, 2.6, BRONZE, { bevel: 0.2 });
    });
    for (const k of [-1, 1]) s.moving(Motion.flag, [k * 9, 22, -5], () => s.cloth(3, 6, (u, v) => [k * 9 + (u - 0.5) * 2.4, 22 - v * (15 - Math.abs(u - 0.5) * -3), -5.1], CRIMSON));
  });
}

/** Fire that never goes out, standing on y. */
function flames(s: Sculpt, y: number, size: number) {
  s.lathe(0, y, 0, [[0.35 * size, 0], [0.5 * size, 0.15 * size], [1.25 * size, 0.7 * size], [1.35 * size, 1 * size], [1.15 * size, 0.95 * size], [0, 0.6 * size]], BRONZE, { seg: 14 });
  s.moving(Motion.sway, [0, y, 0], () => {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2, out = i ? 0.5 * size : 0;
      s.lathe(Math.sin(a) * out, y + 0.7 * size, Math.cos(a) * out, [[0.42 * size, 0], [0.5 * size, 0.35 * size], [0.26 * size, (0.95 + (i % 3) * 0.25) * size], [0, (1.7 + (i % 3) * 0.35) * size]], lit(i % 2 ? 0xffa227 : 0xff7a1c, Glow.always), { seg: 7, smooth: true });
    }
    s.lathe(0, y + 0.7 * size, 0, [[0.4 * size, 0], [0.42 * size, 0.5 * size], [0, 1.9 * size]], lit(0xffe07a, Glow.always), { seg: 7, smooth: true });
  });
}

export function fireBowl(s: Sculpt) {
  s.box(0, 0, 0, 2.4, 0.5, 2.4, DARK, { bevel: 0.08 });
  s.box(0, 0.5, 0, 1.9, 0.5, 1.9, STONE, { bevel: 0.08 });
  s.cyl(0, 1, 0, 0.72, 0.56, 4.6, PALE, { seg: 12 });
  for (const y of [1, 5.4]) s.cyl(0, y, 0, 0.85, 0.85, 0.35, GOLD, { seg: 12 });
  flames(s, 5.8, 1.1);
  s.grounded(0.8);
}

/** A gladiator as tall as a tower, leaning on a sword. Made at the size of a person first. */
export function colossus(s: Sculpt) {
  const SIZE = 18.5, rock = 0xc9b48d, shade = darker(rock, 0.18), patina = 0x4f9a8c;
  s.box(0, -2, 0, 25, 4, 22, DARK, { bevel: 0.3 });
  s.box(0, 2, 0, 22, 4.4, 19, STONE, { bevel: 0.4, taper: 0.96 });
  s.box(0, 6.4, 0, 23.4, 0.9, 20, PALE, { bevel: 0.2 });
  if (s.mid) { s.box(0, 2.9, 9.4, 12, 2.4, 0.5, BRONZE, { bevel: 0.1 }); for (let i = 0; i < 7; i++) s.box((i - 3) * 1.5, 3.5, 9.7, i % 2 ? 0.7 : 1, 1.2, 0.2, darker(C.brass, 0.4), { bevel: 0.02 }); }
  s.at(0, 7.3, -1.4, () => {
    s.both((k) => {
      // Boots, greaves and legs.
      s.ball(0.27, 0.09, 0.09, [0.15, 0.11, 0.25], shade, { seg: 12 });
      s.tube([[0.27, 0.08, 0], [0.25, 0.42, 0.03], [0.17, 0.92, 0]], [0.13, 0.145, 0.17], rock, { seg: 12 });
      s.lathe(0.265, 0.12, 0.015, [[0.15, 0], [0.175, 0.18], [0.155, 0.36], [0.17, 0.4]], BRONZE, { seg: 12 });
      s.ball(0.25, 0.53, 0.12, 0.085, GOLD, { seg: 10 });
      // Shoulders and arms, down to the pommel.
      s.ball(0.44, 1.62, 0, [0.2, 0.17, 0.2], BRONZE, { seg: 14 });
      s.ball(0.5, 1.53, 0, [0.17, 0.12, 0.18], patina, { seg: 12 });
      s.tube([[0.45, 1.55, 0.02], [0.52, 1.22, 0.16], [0.3, 1.16, 0.42], [0.07, 1.17 + k * 0.035, 0.53]], [0.115, 0.115, 0.1, 0.085], rock, { seg: 11, smooth: 10 });
      s.tube([[0.44, 1.18, 0.29], [0.24, 1.165, 0.45]], [0.125, 0.11], BRONZE, { seg: 11, caps: 'flat' });
      s.ball(0.05, 1.17 + k * 0.035, 0.54, [0.11, 0.075, 0.1], rock, { seg: 10 });
    });
    // A skirt of leather strips, belt and breastplate.
    s.lathe(0, 0.72, 0, [[0.43, 0], [0.36, 0.3], [0.3, 0.42]], shade, { seg: 18, flat: 0.8 });
    for (let i = 0; i < 12; i++) s.at(0, 0, 0, () => s.box(0, 0.66, 0.36, 0.16, 0.36, 0.05, i % 2 ? CRIMSON : BRONZE, { bevel: 0.02, taper: [0.8, 1], lean: [0, -0.07] }), { ry: (i / 12) * Math.PI * 2 });
    s.lathe(0, 1.02, 0, [[0.315, 0], [0.335, 0.04], [0.335, 0.11], [0.31, 0.15]], GOLD, { seg: 18, flat: 0.8 });
    s.lathe(0, 1.12, 0, [[0.29, 0], [0.33, 0.18], [0.42, 0.42], [0.36, 0.56], [0.15, 0.63], [0, 0.64]], BRONZE, { seg: 18, flat: 0.72, smooth: true });
    s.ball(0, 1.42, 0.26, [0.13, 0.13, 0.07], GOLD, { seg: 12 });
    // A round head in a helmet, with a crest and a stare.
    s.ball(0, 2.02, 0, [0.35, 0.36, 0.34], shade, { seg: 20 });
    s.ball(0, 2.05, -0.015, [0.4, 0.41, 0.395], BRONZE, { seg: 22, from: 0, to: 0.56 });
    s.both(() => { s.box(0.2, 1.72, 0.25, 0.2, 0.32, 0.16, BRONZE, { bevel: 0.04, taper: [1, 0.9] }); s.ball(0.125, 2, 0.335, [0.06, 0.035, 0.03], lit(0xffc64a, Glow.always), { seg: 8 }); });
    s.box(0, 1.78, 0.36, 0.075, 0.3, 0.07, GOLD, { bevel: 0.02 });
    s.lathe(0, 2.05, -0.015, [[0.41, 0], [0.47, 0.005], [0.47, 0.055], [0.41, 0.07]], GOLD, { seg: 22 });
    s.tube([[0, 2.16, 0.4], [0, 2.5, 0.29], [0, 2.63, 0], [0, 2.5, -0.33], [0, 2.1, -0.5], [0, 1.75, -0.46]], [0.05, 0.12, 0.14, 0.14, 0.11, 0.04], CRIMSON, { seg: 9, smooth: 16 });
    // The cape, heavy with moss at the hem.
    s.cloth(8, 6, (u, v) => { const a = (u - 0.5) * 2.5; return [Math.sin(a) * (0.42 + v * 0.22), 1.7 - v * 1.62, -0.12 - Math.cos(a) * (0.24 + v * 0.26) - Math.sin(u * 25) * 0.025 * v]; }, patina, { back: darker(patina, 0.3), shade: [0.75, 1] });
    // The sword, its point between the feet.
    s.slab(0, -0.02, 0.55, [[0, 0], [0.1, 0.16], [0.085, 0.98], [-0.085, 0.98], [-0.1, 0.16]], 0.05, metal(0xaeb9c2, 0.85), { bevel: 0.02 });
    s.box(0, 0.96, 0.55, 0.42, 0.07, 0.1, GOLD, { bevel: 0.02 });
    s.cyl(0, 1.02, 0.55, 0.045, 0.045, 0.24, C.woodDark, { seg: 9 });
    s.ball(0, 1.3, 0.55, 0.075, pulse(0xff5a3c), { seg: 12 });
  }, { s: SIZE });
  if (s.mid) for (let i = 0; i < 9; i++) { const a = i * 2.4; s.blob(Math.sin(a) * 10.5, 7.2, Math.cos(a) * 8.6, [2 + (i % 3), 0.7, 1.5 + (i % 2)], i % 2 ? C.leaf : C.leafDark, { seed: i, detail: 1 }); }
}

// ---- on the floor -----------------------------------------------------------------------

/** 0 whole, 1 and 2 broken off, 3 fallen over. */
export function column(s: Sculpt, v: number) {
  const drum = (y: number, h: number) => {
    s.cyl(0, y, 0, 0.62, 0.6, h, PALE, { seg: 12, bevel: 0.05 });
    if (s.fine) for (let i = 0; i < 10; i++) s.at(0, 0, 0, () => s.box(0, y + 0.08, 0.6, 0.1, h - 0.16, 0.05, DARK, { bevel: 0.01 }), { ry: (i / 10) * Math.PI * 2 });
  };
  const foot = () => { s.box(0, 0, 0, 1.9, 0.35, 1.9, STONE, { bevel: 0.05 }); s.cyl(0, 0.35, 0, 0.85, 0.7, 0.3, STONE, { seg: 12 }); };
  const head = () => { s.cyl(0, 0, 0, 0.64, 0.95, 0.45, STONE, { seg: 12 }); s.box(0, 0.45, 0, 2, 0.35, 2, STONE, { bevel: 0.05 }); };
  foot();
  if (v === 0) { drum(0.6, 4.6); s.at(0, 5.2, 0, head); }
  else {
    const h = [0, 2.9, 1.7, 0.9][v];
    drum(0.6, h);
    s.at(0.1, 0.6 + h, 0, () => s.slab(0, -0.1, 0, [[-0.55, 0], [0.5, 0], [0.35, 0.6], [0, 0.25], [-0.3, 0.75]], 0.8, PALE, { bevel: 0.05 }));
    if (v === 3) s.at(1.1, 0.6, 1.4, () => { s.cyl(0, -1.4, 0, 0.6, 0.6, 1.5, PALE, { seg: 12 }); s.cyl(0, 0.3, 0, 0.6, 0.6, 1.3, PALE, { seg: 12 }); }, { rx: Math.PI / 2, ry: 0.5 });
    else s.blob(1.3, 0.25, 0.8, [0.6, 0.45, 0.5], STONE, { facet: true, seed: v, detail: 1 });
  }
  s.grounded(0.7);
}

export function urn(s: Sculpt, v: number) {
  const clay = v ? 0xb8623c : 0x8a5a3e;
  s.lathe(0, 0, 0, [[0.34, 0], [0.42, 0.08], [0.78, 0.7], [0.8, 1.05], [0.6, 1.42], [0.36, 1.55], [0.36, 1.68], [0.5, 1.8], [0.4, 1.8], [0.28, 1.6], [0, 1.4]], clay, { seg: 16, smooth: true });
  s.lathe(0, 0.86, 0, [[0.79, 0], [0.82, 0.03], [0.81, 0.24], [0.77, 0.27]], v ? C.cream : TEAL, { seg: 16 });
  s.both(() => s.tube([[0.4, 1.6, 0], [0.75, 1.62, 0], [0.76, 1.25, 0]], 0.06, darker(clay, 0.2), { seg: 6 }));
  s.grounded(0.5);
}

/** Lost by one of the giants, long ago. */
export function giantHelmet(s: Sculpt) {
  s.at(0, 0.2, 0, () => {
    s.ball(0, 2, 0, [2.7, 2.9, 2.8], BRONZE, { seg: 22, from: 0, to: 0.66 });
    s.lathe(0, 1.9, 0, [[2.7, 0], [3, 0.03], [3, 0.4], [2.7, 0.5]], GOLD, { seg: 22 });
    s.both(() => { s.box(1.35, -0.7, 1.9, 1.3, 2.7, 0.5, BRONZE, { bevel: 0.12 }); s.ball(0.85, 1.6, 2.4, [0.55, 0.32, 0.4], 0x2a2420, { seg: 10 }); });
    s.box(0, 0.2, 2.6, 0.45, 2.2, 0.5, GOLD, { bevel: 0.1 });
    s.tube([[0, 3.4, 2.4], [0, 5, 1.4], [0, 5.4, -0.4], [0, 4.2, -2.4], [0, 2.2, -3.1]], [0.2, 0.42, 0.5, 0.45, 0.2], CRIMSON, { seg: 8, smooth: 12 });
  }, { rz: 0.16, rx: -0.1 });
  s.lathe(0, 0, 0, [[3.3, 0], [2.6, 0.32], [0, 0.35]], 0xdcb877, { seg: 18 });
}

/** Ribs to walk between, and a skull. */
export function bones(s: Sculpt) {
  const bone = 0xf0e6cf, old = 0xd6c8a8;
  s.tube([[0, 0.5, 5], [0, 5, 3], [0, 6.4, 0], [0, 5.6, -3], [0, 2.4, -6], [0, 0.1, -8]], [0.3, 0.5, 0.55, 0.45, 0.3, 0.1], old, { seg: 8, smooth: 18 });
  for (let i = 0; i < 6; i++) {
    const z = 3.4 - i * 1.65, top = 4.6 + Math.sin((i / 5) * Math.PI) * 1.7 - (i > 3 ? (i - 3) * 1.1 : 0), wide = 2.6 + Math.sin((i / 5) * Math.PI) * 1.7;
    s.both((k) => { if (k > 0 || i !== 2) s.tube([[0, top, z], [wide * 0.85, top * 0.92, z + 0.1], [wide * 1.08, top * 0.45, z + 0.3], [wide * 0.72, -0.2, z + 0.8]], [0.3, 0.3, 0.26, 0.12], bone, { seg: 7, smooth: 10 }); });
  }
  s.at(0, 0.9, 6.6, () => {
    s.ball(0, 0.5, 0, [1.5, 1.25, 1.6], bone, { seg: 16, pow: 2.4 });
    s.box(0, -0.7, 1.3, 1.7, 1.1, 1.6, bone, { bevel: 0.3 });
    s.both(() => { s.ball(0.62, 0.55, 1.25, [0.42, 0.46, 0.4], 0x3a2e28, { seg: 10 }); s.tube([[1.1, 1.2, -0.3], [2, 2, -0.4], [2.2, 3.1, 0.2]], [0.35, 0.25, 0.04], old, { seg: 7, smooth: 8 }); });
    if (s.mid) for (let i = 0; i < 4; i++) s.cyl(-0.6 + i * 0.4, -1, 2.05, 0.05, 0.16, 0.45, 0xffffff, { seg: 6 });
  });
}

export function iceSpire(s: Sculpt, v: number) {
  const r = rng(v * 17 + 3), n = 4 + v;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r(), out = i ? 0.5 + r() * 0.6 : 0, h = i ? 1.6 + r() * 2.6 : 5 + v * 0.9, w = i ? 0.35 + r() * 0.3 : 0.85;
    s.at(Math.sin(a) * out, -0.2, Math.cos(a) * out, () => {
      s.cyl(0, 0, 0, w * 0.85, w, h * 0.35, { c: i % 2 ? 0x9fdcf2 : 0xc4ecf8, shine: 0.6 }, { seg: 6, bevel: 0.02 });
      s.cyl(0, h * 0.35, 0, w, 0.02, h * 0.65, { c: i % 2 ? 0xb7e7f7 : 0xe4f7fc, shine: 0.7 }, { seg: 6, bevel: 0.01 });
    }, { rx: Math.cos(a) * 0.32 * (i ? 1 : 0.15), rz: -Math.sin(a) * 0.32 * (i ? 1 : 0.15) });
  }
  // A light deep inside, for the night.
  s.cyl(0, 0.2, 0, 0.88, 0.9, 0.5, lit(0x6fd2ff, Glow.lamp), { seg: 6 });
  s.lathe(0, 0, 0, [[1.9, 0], [1.3, 0.22], [0, 0.3]], 0xf3fafc, { seg: 12 });
}

const LAVA = lit(0xff6a1f, Glow.always);

export function emberRock(s: Sculpt, v: number) {
  const r = rng(v * 23 + 5), n = 3 + v;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r(), out = i ? 0.9 : 0, h = i ? 1.1 + r() * 1.3 : 2.6 + v * 0.6, w = i ? 0.8 : 1.25;
    s.at(Math.sin(a) * out, -0.15, Math.cos(a) * out, () => {
      s.cyl(0, 0, 0, w, w * 0.62, h * 0.7, i % 2 ? 0x3a3438 : 0x2c282c, { seg: 5, bevel: 0.05 });
      s.cyl(0, h * 0.7, 0, w * 0.62, w * 0.16, h * 0.3, 0x453d40, { seg: 5, bevel: 0.03 });
      // Cracks that glow.
      if (s.mid) for (let k = 0; k < 2; k++) s.at(0, 0, 0, () => s.tube([[0.1, 0.1, w * 0.86], [-0.12, h * 0.25, w * 0.76], [0.1, h * 0.45, w * 0.66], [0, h * 0.68, w * 0.56]], [0.09, 0.06, 0.05, 0.02], LAVA, { seg: 4 }), { ry: k * 2.4 + i });
    }, { ry: r() * 3, rx: (r() - 0.5) * 0.3 });
  }
  s.lathe(0, 0, 0, [[1.75, 0], [1.5, 0.06], [0, 0.07]], LAVA, { seg: 9 });
}

export function lavaPool(s: Sculpt) {
  s.lathe(0, 0.12, 0, [[2.7, 0], [2.6, 0.06], [0, 0.08]], LAVA, { seg: 16 });
  s.moving(Motion.bob, [0, 0.2, 0], () => { for (let i = 0; i < 4; i++) s.ball(Math.sin(i * 2) * 1.3, 0.22, Math.cos(i * 2.6) * 1.3, [0.5, 0.16, 0.5], lit(0xffc14a, Glow.always), { seg: 9 }); });
  for (let i = 0; i < 13; i++) { const a = (i / 13) * Math.PI * 2; s.blob(Math.sin(a) * 2.85, 0.25, Math.cos(a) * 2.85, [0.85, 0.5 + (i % 3) * 0.22, 0.75], i % 2 ? 0x2c282c : 0x3d3639, { facet: true, seed: i, detail: 1 }); }
}

/** A small one, that never stops spitting. */
export function volcano(s: Sculpt) {
  const r = rng(12), sides = 9;
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2, h = 6.4 + r() * 1.6;
    s.at(Math.sin(a) * 1.9, -0.3, Math.cos(a) * 1.9, () => s.box(0, 0, 0, 5.4, h, 6.6, i % 2 ? 0x3a3438 : 0x2c282c, { taper: [0.3, 0.16], lean: [0, -1.5], bevel: 0.25 }), { ry: a });
    if (i % 3 === 0) s.at(0, 0, 0, () => s.tube([[0.2, 7.2, 0.9], [-0.2, 5.6, 2.4], [0.3, 3.2, 4.1], [-0.2, 1.2, 5.6], [0.3, 0.2, 6.6]], [0.5, 0.45, 0.5, 0.42, 0.6], LAVA, { seg: 6, smooth: 12 }), { ry: a + 0.35 });
  }
  s.cyl(0, 5.6, 0, 1.5, 1.35, 1.5, LAVA, { seg: 10 });
  s.moving(Motion.bob, [0, 7, 0], () => { for (let i = 0; i < 9; i++) s.ball(Math.sin(i * 2.4) * (0.4 + i * 0.13), 7.4 + (i * 0.37) % 3, Math.cos(i * 2.4) * (0.4 + i * 0.13), 0.14 + (i % 3) * 0.09, lit(i % 2 ? 0xffc14a : 0xff7a1c, Glow.always), { seg: 6 }); });
  // Smoke, in slow lumps.
  s.moving(Motion.sway, [0, 7, 0], () => { for (let i = 0; i < 4; i++) s.blob(0.3 * i, 8.6 + i * 0.75, 0.2 * i, 0.7 + i * 0.16, i % 2 ? 0x8d8588 : 0x776f73, { seed: i, detail: 1 }); });
}
