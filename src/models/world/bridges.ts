import { BRIDGES, CROWN, GATE, PIER, ropeAt, TOWER } from '../../engine/bridges/plan';
import { TILE } from '../fine/tiles';
import { C, darker, lit, metal, mix, pulse, type Paint } from '../kit/paint';
import { rng } from '../kit/rng';
import { Motion, type Sculpt, type V2, type V3 } from '../kit/sculpt';
import { crossed } from './arena';

/**
 * The bridges to the islands, in pieces of one length. Each variant is another piece, and `v` counts them from the town. In a piece z runs along
 * the bridge from its own middle, away from the town, and y is the height in the world, because no two of them are equally high.
 */

const STONE = 0xdcc79c, PALE = 0xeedfbd, DARK = 0xb39a72, WET = 0x77805f, CRIMSON = 0xb8322f, TEAL = 0x2f8f93;
const GOLD = metal(C.gold, 0.7), BRONZE = metal(0xb98a4a, 0.65);
/** Down into the seabed, wherever that is. */
const DEEP = -10;

/** In `fn`, x runs along the bridge and y up. For outlines seen from the side. */
const sideways = (s: Sculpt, x: number, fn: () => void) => s.at(x, 0, 0, fn, { ry: -Math.PI / 2 });
/** In `fn`, outlines are seen from above: x to the side and y along the bridge. Whatever is made there is `h` high, from y up. */
const fromAbove = (s: Sculpt, y: number, h: number, outline: V2[], paint: Paint, bevel = 0) => s.at(0, y + h / 2, 0, () => s.slab(0, 0, 0, outline.map(([x, z]) => [x, -z] as V2), h, paint, { bevel }), { rx: -Math.PI / 2 });

// --- The Gladiator Bridge ---------------------------------------------------

const stone = BRIDGES.gladiator, ARCH = stone.length / stone.pieces, EDGE = stone.half + 0.7;
/** The arch begins this high above the water. */
const SPRING = 1.3;

/** The balcony on a pier, or the tower of stone under it, as an outline from above. `k` is the side. */
const bulge = (k: number, out: number, long: number): V2[] => [[k * (EDGE - 0.5), -long], [k * EDGE, -long], [k * (EDGE + out), -long * 0.5], [k * (EDGE + out), long * 0.5], [k * EDGE, long], [k * (EDGE - 0.5), long]];

/** A small bowl with a fire in it, on the wall. */
function lamp(s: Sculpt, x: number, y: number, z: number) {
  s.cyl(x, y, z, 0.16, 0.12, 0.5, PALE, { seg: 8 });
  s.lathe(x, y + 0.5, z, [[0.1, 0], [0.36, 0.2], [0.4, 0.34], [0.3, 0.32]], BRONZE, { seg: 10 });
  for (const [r, h, c] of [[0.24, 0.62, 0xff8a2b], [0.15, 0.42, 0xffd873]] as const) s.lathe(x, y + 0.72, z, [[r * 0.8, 0], [r, h * 0.25], [r * 0.5, h * 0.7], [0, h]], lit(c), { seg: 7 });
}

export function gladiatorPiece(s: Sculpt, v: number) {
  const from = v * ARCH, half = ARCH / 2, deck = (z: number) => stone.deck(from + half + z), slope = (z: number) => Math.atan2(deck(z + 0.5) - deck(z - 0.5), 1);
  const steps = s.fine ? 10 : s.mid ? 6 : 3, over = (n: number, a = -half, e = half) => Array.from({ length: n + 1 }, (_, i) => a + ((e - a) * i) / n);
  /** A band along the bridge that follows the deck, between two heights above it. */
  const band = (x: number, lo: number, hi: number, thick: number, paint: Paint, a = -half, e = half, bevel = 0) =>
    sideways(s, x, () => s.slab(0, 0, 0, [...over(steps, a, e).map((z): V2 => [z, deck(z) + hi]), ...over(steps, a, e).reverse().map((z): V2 => [z, deck(z) + lo])], thick, paint, { bevel }));

  // The arch, with half a pier on either side. Close to the banks there is no room for one.
  const foot = half - PIER.half, rise = deck(0) - CROWN - SPRING, open = rise > 1.4, bits = s.fine ? 14 : s.mid ? 8 : 5;
  const curve = (t: number, grow = 0): V2 => [-Math.cos(t * Math.PI) * (foot + grow), SPRING + Math.sin(t * Math.PI) * (rise + grow)];
  sideways(s, 0, () => s.slab(0, 0, 0, [
    ...over(steps).map((z): V2 => [z, deck(z) - 0.08]), [half, DEEP],
    ...(open ? [[foot, DEEP] as V2, ...Array.from({ length: bits + 1 }, (_, i) => curve(1 - i / bits)), [-foot, DEEP] as V2] : []), [-half, DEEP],
  ], EDGE * 2, STONE, { bevel: 0 }));

  // The wall on both sides, broken by the balconies, and a ledge under it.
  const first = v ? PIER.long : 0, last = v < stone.pieces - 1 ? PIER.long : 0;
  for (const k of [-1, 1]) {
    band(k * (stone.half + 0.36), -0.1, 0.92, 0.5, STONE, -half + first, half - last);
    band(k * (stone.half + 0.36), 0.92, 1.1, 0.68, PALE, -half + first, half - last, 0.04);
    band(k * (EDGE + 0.06), -0.95, -0.55, 0.36, PALE);
  }
  if (s.mid) {
    // The stones of the arch, light and dark in turn.
    const n = s.fine ? 17 : 9;
    if (open) for (const k of [-1, 1]) sideways(s, k * (EDGE + 0.04), () => {
      for (let i = 0; i < n; i++) {
        const a = i / n, b = (i + 1) / n, key = i === (n - 1) / 2, wide = key ? 1.15 : 0.78;
        s.slab(0, 0, 0, [curve(a), curve((a + b) / 2), curve(b), curve(b, wide), curve((a + b) / 2, wide), curve(a, wide)], key ? 0.42 : 0.24, key ? PALE : i % 2 ? DARK : PALE, { bevel: 0.03 });
      }
    });
    // Paving: rows of slabs from wall to wall.
    const rows = Math.round(ARCH / (s.fine ? 1.05 : 2.1)), r = rng(90 + v), wide = stone.half + 0.12;
    for (let i = 0; i < rows; i++) {
      const z = -half + (ARCH * (i + 0.5)) / rows, long = ARCH / rows;
      s.at(0, deck(z), z, () => {
        if (!s.fine) { s.box(0, -0.1, 0, wide * 2, 0.1, long, i % 2 ? 0xcdb88e : 0xc3ad83, { bevel: 0 }); return; }
        let x = -wide;
        while (x < wide - 0.05) {
          const w = Math.min(wide - x, wide - x < 1.7 ? 9 : 0.95 + r() * 0.65);
          s.box(x + w / 2, -0.12, 0, w - 0.045, 0.12 + (r() - 0.5) * 0.012, long - 0.045, mix(0xd2bd92, 0xa99470, r() * 0.8), { bevel: 0.025, open: true });
          x += w;
        }
      }, { rx: -slope(z) });
    }
    // Fires on the wall, half-way over each arch.
    for (const k of [-1, 1]) lamp(s, k * (stone.half + 0.36), deck(0) + 1.1, 0);
    // The middle arch is the pride of it: a shield with crossed swords over the boats.
    if (v === (stone.pieces - 1) / 2) for (const k of [-1, 1]) s.at(k * (EDGE + 0.3), deck(0) + 0.2, 0, () => {
      s.at(0, 0, 0, () => s.cyl(0, 0, 0, 1.15, 0.95, 0.28, BRONZE, { seg: 18 }), { rx: Math.PI / 2 });
      s.at(0, 0, 0.2, () => crossed(s, 0, GOLD), { s: 1.5 });
    }, { ry: (k * Math.PI) / 2 });
  }

  // The pier where this piece begins: a bow of stone against the waves, a round tower on it and a balcony on top.
  if (!v) return;
  s.at(0, 0, -half, () => {
    const y = deck(-half), at = EDGE + 2.9, w = PIER.half + 0.25;
    const bow = (more: number): V2[] => [[-at - more * 1.4, 0], [-EDGE + 0.2, -w - more], [EDGE - 0.2, -w - more], [at + more * 1.4, 0], [EDGE - 0.2, w + more], [-EDGE + 0.2, w + more]];
    fromAbove(s, DEEP, 0.6 - DEEP, bow(0.35), WET);
    if (y > 3) fromAbove(s, 0.6, SPRING - 0.3, bow(0), DARK, 0.06);
    if (y > 3 && s.mid) fromAbove(s, SPRING + 0.3, 0.28, bow(0.12), PALE, 0.05);
    for (const k of [-1, 1]) {
      fromAbove(s, Math.min(0.6, y - 2), y - 0.7 - Math.min(0.6, y - 2), bulge(k, PIER.balcony * 0.62, PIER.long * 0.78), STONE);
      // It widens in two steps up to the balcony.
      if (s.mid) fromAbove(s, y - 1.25, 0.6, bulge(k, PIER.balcony * 0.8, PIER.long * 0.9), DARK, 0.06);
      fromAbove(s, y - 0.7, 0.7, bulge(k, PIER.balcony, PIER.long), PALE, s.mid ? 0.06 : 0);
      const line = bulge(k, PIER.balcony - 0.3, PIER.long - 0.28).slice(1, 5);
      line.slice(1).forEach(([x, z], i) => {
        const [px, pz] = line[i], long = Math.hypot(x - px, z - pz) + 0.4;
        s.at((x + px) / 2, y, (z + pz) / 2, () => {
          s.box(0, 0, 0, 0.46, 0.92, long, STONE, { bevel: 0.03 });
          s.box(0, 0.92, 0, 0.64, 0.18, long + 0.12, PALE, { bevel: 0.04 });
        }, { ry: Math.atan2(x - px, z - pz) });
      });
      // A long pennant down the front of it.
      if (s.mid && y > 5) {
        const x = k * (EDGE + PIER.balcony * 0.62 + 0.32), long = Math.min(5.2, y - 2.6);
        s.box(x, y - 1.3, 0, 0.2, 0.16, 1.9, GOLD, { bevel: 0.04 });
        s.moving(Motion.flag, [x, y - 1.3, 0], () => {
          s.cloth(2, 5, (u, t) => [x + k * 0.06, y - 1.3 - t * long * (t === 1 ? 1 - 0.14 * (1 - Math.abs(u - 0.5) * 2) : 1), (u - 0.5) * 1.6], v % 2 ? CRIMSON : TEAL);
          s.cloth(1, 1, (u, t) => [x + k * 0.14, y - 1.3 - long * (0.3 + t * 0.22), (u - 0.5) * 0.6], GOLD);
        });
      }
    }
  });
}

/** The gate at either end: two towers with an arch between them. People come in from -z. Its foot is at the height of the deck. */
export function gladiatorGate(s: Sculpt) {
  const { half, high } = GATE, thick = 2.6, tower = 2.7, top = high + 2.4;
  const bits = s.fine ? 14 : 7, arc = Array.from({ length: bits + 1 }, (_, i): V2 => [-Math.cos((i / bits) * Math.PI) * half, high - half + Math.sin((i / bits) * Math.PI) * half]);
  s.slab(0, 0, 0, [[-half - 0.2, 0], [-half, 0], ...arc, [half, 0], [half + 0.2, 0], [half + 0.2, top], [-half - 0.2, top]], thick, STONE, { bevel: 0.04 });
  if (s.mid) for (const face of [-1, 1]) {
    const n = 13;
    for (let i = 0; i < n; i++) {
      const at = (t: number, more: number): V2 => [-Math.cos(t * Math.PI) * (half + more), high - half + Math.sin(t * Math.PI) * (half + more)], key = i === 6;
      s.slab(0, 0, face * (thick / 2 + 0.04), [at(i / n, 0), at((i + 1) / n, 0), at((i + 1) / n, key ? 1 : 0.62), at(i / n, key ? 1 : 0.62)], key ? 0.4 : 0.22, i % 2 ? DARK : PALE, { bevel: 0.03 });
    }
    s.at(0, high + 1.25, face * (thick / 2 + 0.1), () => { s.at(0, 0, 0, () => s.cyl(0, -0.1, 0, 0.95, 0.8, 0.24, BRONZE, { seg: 16 }), { rx: Math.PI / 2 }); s.at(0, 0, 0.16, () => crossed(s, 0, GOLD), { s: 1.35 }); }, { ry: face < 0 ? Math.PI : 0 });
  }
  s.box(0, top, 0, half * 2 + 0.6, 0.4, thick + 0.5, PALE, { bevel: 0.06 });
  if (s.mid) for (let i = 0; i < 5; i++) for (const z of [-1, 1]) s.box((i - 2) * 1.5, top + 0.4, z * (thick / 2 - 0.05), 0.85, 0.7, 0.5, STONE, { bevel: 0.05 });
  for (const k of [-1, 1]) s.at(k * (half + tower / 2 + 0.1), 0, 0, () => {
    s.box(0, -4, 0, tower + 0.7, 5.1, thick + 1.4, DARK, { bevel: 0.08 });
    s.box(0, 1.1, 0, tower, top + 1.2, thick + 0.8, STONE, { bevel: 0.08, taper: 0.95 });
    s.box(0, top + 2.3, 0, tower + 0.5, 0.5, thick + 1.2, PALE, { bevel: 0.08 });
    if (!s.mid) return;
    for (const x of [-1, 1]) for (const z of [-1, 0, 1]) s.box(x * (tower / 2), top + 2.8, z * (thick / 2 + 0.2), 0.6, 0.75, 0.7, STONE, { bevel: 0.05 });
    s.lathe(0, top + 2.8, 0, [[0.5, 0], [0.4, 0.5], [0.95, 0.95], [1.05, 1.3], [0.8, 1.25]], BRONZE, { seg: 14 });
    for (const [r, h, c] of [[0.72, 1.7, 0xff8a2b], [0.45, 1.15, 0xffd873]] as const) s.lathe(0, top + 3.9, 0, [[r * 0.8, 0], [r, h * 0.25], [r * 0.5, h * 0.7], [0, h]], lit(c), { seg: 9 });
    for (const face of [-1, 1]) {
      const z = face * (thick / 2 + 0.52);
      s.box(0, top + 0.5, z, 1.9, 0.16, 0.2, GOLD, { bevel: 0.04 });
      s.moving(Motion.flag, [0, top + 0.5, z], () => {
        s.cloth(2, 5, (u, t) => [(u - 0.5) * 1.6, top + 0.5 - t * 5 * (t === 1 ? 1 - 0.12 * (1 - Math.abs(u - 0.5) * 2) : 1), z + face * 0.08], CRIMSON);
        s.cloth(1, 1, (u, t) => [(u - 0.5) * 0.6, top - 1 - t * 1.1, z + face * 0.16], GOLD);
      });
    }
  });
  s.grounded(1);
}

// --- The Wobbly Bridge ------------------------------------------------------

const rope = BRIDGES.wobbly, SPAN = rope.length / rope.pieces;
const TIMBER = 0x9c6f45, OLD = 0x7d5a3c, HEMP = 0xd8bd86, ORBS = [0x8fe8ff, 0xffc46b, 0xc79bf0, 0x9df5b4];
/** How far from the middle the big ropes hang: from the legs of one tower to the handrail, and out again to the next. */
const wideAt = (at: number) => { const t = (at / rope.length) * 2 - 1; return rope.half + 0.28 + (TOWER.half - rope.half - 0.28) * t * t; };

export function wobblyPiece(s: Sculpt, v: number) {
  const from = v * SPAN + SPAN / 2, half = SPAN / 2, deck = (z: number) => rope.deck(from + z), r = rng(400 + v);
  const line = (n: number, f: (z: number) => V3, a = -half, e = half) => Array.from({ length: n + 1 }, (_, i) => f(a + ((e - a) * i) / n));
  const slope = (z: number) => Math.atan2(deck(z + 0.5) - deck(z - 0.5), 1), n = s.fine ? 8 : s.mid ? 5 : 3;
  // Planks that nobody has measured.
  const planks = s.fine ? Math.round(SPAN / 0.43) : s.mid ? Math.round(SPAN / 0.86) : 4;
  for (let i = 0; i < planks; i++) {
    const z = -half + (SPAN * (i + 0.5)) / planks, long = SPAN / planks;
    s.at((r() - 0.5) * 0.14, deck(z), z, () => s.box(0, -0.1, 0, rope.half * 2 + 0.3 + r() * 0.22, 0.1, long * (s.mid ? 0.88 : 1), [TIMBER, 0xb58350, OLD, 0xa87848][Math.floor(r() * 4)], { bevel: 0.022 }), { rx: -slope(z), ry: s.mid ? (r() - 0.5) * 0.07 : 0 });
  }
  const a = Math.max(-half, TOWER.at - from), e = Math.min(half, rope.length - TOWER.at - from);
  for (const k of [-1, 1]) {
    s.tube(line(n, (z) => [k * (rope.half - 0.1), deck(z) - 0.2, z]), 0.09, HEMP, { seg: 6, caps: 'flat' });
    // The big rope from tower to tower.
    s.tube(line(n, (z) => [k * wideAt(from + z), ropeAt(rope, from + z), z], a, e), 0.13, HEMP, { seg: 8, caps: 'flat' });
    if (!s.mid) continue;
    for (const up of [1.05, 0.56]) s.tube(line(n, (z) => [k * (rope.half + 0.22), deck(z) + up, z]), up > 1 ? 0.055 : 0.035, HEMP, { seg: 5, caps: 'flat' });
    // The ropes that it hangs on, and a knot at the foot of each.
    const hangers = Math.round(SPAN / 1.8);
    for (let i = 0; i < hangers; i++) {
      const z = -half + (SPAN * (i + 0.5)) / hangers, top = ropeAt(rope, from + z);
      if (z < a + 0.3 || z > e - 0.3) continue;
      s.tube([[k * (rope.half + 0.18), deck(z) - 0.16, z], [k * (rope.half + 0.22), deck(z) + 1.05, z], [k * wideAt(from + z), top, z]], 0.032, HEMP, { seg: 5 });
      if (s.fine) { s.ball(k * (rope.half + 0.2), deck(z) - 0.14, z, 0.1, darker(HEMP, 0.15), { seg: 7 }); s.ball(k * (rope.half + 0.22), deck(z) + 1.05, z, 0.085, darker(HEMP, 0.1), { seg: 7 }); }
      // Now and then something that glows, in the colours of the Wilds.
      if (i % 4 === (k > 0 ? 1 : 3)) {
        const c = ORBS[(v * 2 + i) % 4], y = Math.max(deck(z) + 1.42, Math.min(top - 0.35, deck(z) + 2.5)), x = k * (rope.half + 0.36);
        s.moving(Motion.sway, [x, y + 0.4, z], () => { s.tube([[x, y + 0.5, z], [x, y + 0.2, z]], 0.02, C.ink, { seg: 4 }); s.cyl(x, y + 0.16, z, 0.13, 0.05, 0.1, C.gold, { seg: 7 }); s.ball(x, y, z, 0.2, pulse(c), { seg: 10 }); });
      }
    }
    // Small flags along the handrail.
    if (s.fine) for (let i = 0; i < Math.round(SPAN / 0.75); i++) {
      const z = -half + (SPAN * (i + 0.5)) / Math.round(SPAN / 0.75), x = k * (rope.half + 0.24), y = deck(z) + 1.02;
      s.moving(Motion.flag, [x, y, z], () => s.sheet([x, y, z - 0.17], [x, y, z + 0.17], [x + k * 0.02, y - 0.36, z + 0.02], [x + k * 0.02, y - 0.36, z - 0.02], [0xe8604c, 0xf2bd3e, 0x2f8f93, 0xf5ead2, 0x7d5fb2][(i + v) % 5]));
    }
  }
  // Cross-beams under the planks.
  if (s.fine) for (let i = 0; i < 5; i++) { const z = -half + (SPAN * (i + 0.5)) / 5; s.at(0, deck(z) - 0.26, z, () => s.cyl(0, -rope.half - 0.2, 0, 0.09, 0.09, rope.half * 2 + 0.4, OLD, { seg: 7 }), { rz: Math.PI / 2 }); }
}

/** One of the two towers that the bridge hangs on. The bridge goes off along +z, and behind it the ropes come down to two boulders. */
export function wobblyTower(s: Sculpt) {
  const { half, high } = TOWER, moss = 0x6f9c4e;
  s.both((k) => {
    // Crooked trunks, thick at the foot.
    s.of(TILE.bark, () => s.tube([[half + 0.75, -3, 0.1], [half + 0.5, 0.4, 0.12], [half + 0.22, 3.4, -0.1], [half + 0.12, 7, 0.1], [half - 0.02, high + 0.9, 0]], [0.95, 0.72, 0.5, 0.42, 0.34], OLD, { seg: 11, smooth: 12 }));
    if (s.mid) {
      for (const [a, d] of [[0.4, 1.5], [2.2, 1.4], [4.1, 1.45]]) s.tube([[half + 0.55, 0.9, 0.1], [half + 0.6 + Math.sin(a) * d * 0.6, 0.35, Math.cos(a) * d * 0.6], [half + 0.6 + Math.sin(a) * d, -0.4, Math.cos(a) * d]], [0.34, 0.26, 0.12], OLD, { seg: 7, smooth: 5 });
      s.blob(half + 0.55, 0.35, 0.55, [0.7, 0.32, 0.5], moss, { seed: 4, detail: 1 });
      for (const y of [3.7, high - 0.2]) for (let i = 0; i < 3; i++) s.lathe(half + 0.17, y + i * 0.13, 0, [[0.46, 0], [0.54, 0.06], [0.46, 0.12]], HEMP, { seg: 12 });
      // Mushrooms that light the way at night.
      for (const [x, z, h, c] of [[1.5, 0.7, 1.1, ORBS[0]], [1.95, 0.1, 0.7, ORBS[2]], [1.2, -0.8, 0.85, ORBS[3]]] as const) {
        s.tube([[half + x, -0.2, z], [half + x + 0.05, h * 0.6, z], [half + x, h, z]], [0.13, 0.09, 0.08], C.cream, { seg: 7 });
        s.lathe(half + x, h - 0.08, z, [[0.06, 0], [0.42, 0.02], [0.36, 0.2], [0.16, 0.34], [0, 0.38]], pulse(c), { seg: 12, smooth: true });
      }
      // A lantern on a stick for each side.
      s.tube([[half + 0.1, 5.2, 0.2], [half - 0.5, 5.6, 0.75], [half - 0.85, 5.45, 1]], [0.1, 0.07, 0.05], OLD, { seg: 6 });
      s.ball(half - 0.85, 5.02, 1, 0.3, pulse(k > 0 ? ORBS[1] : ORBS[0]), { seg: 12 });
      s.cyl(half - 0.85, 5.26, 1, 0.17, 0.06, 0.14, C.gold, { seg: 8 });
    }
    // The rope over the top, and down to its boulder.
    s.tube([[half, high, 0.4], [half, high + 0.14, 0], [half + 0.5, high * 0.5, -high * 0.42], [half + 0.9, 0.5, -high * 0.8]], 0.13, HEMP, { seg: 8 });
    s.blob(half + 0.9, 0.2, -high * 0.8 - 0.2, [1.25, 1.05, 1.1], 0x8d9a9a, { facet: true, seed: 6, detail: 1 });
    if (s.mid) for (let i = 0; i < 3; i++) s.tube([[half - 0.25, 0.1, -high * 0.8 - 0.4 + i * 0.22], [half + 0.9, 1.34, -high * 0.8 - 0.4 + i * 0.22], [half + 2.05, 0.1, -high * 0.8 - 0.4 + i * 0.22]], 0.1, HEMP, { seg: 6, smooth: 8 });
  });
  // The beams, and a creature with horns that looks out over the water on both sides.
  for (const [y, w, thick] of [[4.1, 3.5, 0.24], [high, 3.6, 0.3]] as const) s.of(TILE.bark, () => s.tube([[-w, y - 0.1, 0], [0, y + 0.12, 0.05], [w, y, 0]], [thick * 0.8, thick, thick * 0.75], TIMBER, { seg: 9, smooth: 5 }));
  if (s.mid) for (const k of [-1, 1]) s.tube([[-k * half, 4.6, 0], [k * half, high - 0.5, 0]], 0.13, OLD, { seg: 7 });
  s.at(0, high + 0.75, 0, () => {
    s.ball(0, 0.2, 0, [1.05, 0.85, 0.75], TIMBER, { seg: 14, pow: 2.5 });
    for (const face of [-1, 1]) {
      for (const k of [-1, 1]) { s.ball(k * 0.42, 0.38, face * 0.66, [0.24, 0.27, 0.12], pulse(0xffd98c), { seg: 10 }); if (s.mid) s.ball(k * 0.42, 0.36, face * 0.77, [0.09, 0.14, 0.05], C.ink, { seg: 7 }); }
      if (s.mid) { s.tube([[-0.5, -0.12, face * 0.68], [0, -0.3, face * 0.78], [0.5, -0.12, face * 0.68]], 0.06, darker(OLD, 0.4), { seg: 6 }); for (const k of [-1, 1]) s.cyl(k * 0.28, -0.42, face * 0.74, 0.01, 0.075, 0.24, C.cream, { seg: 6 }); }
    }
    for (const k of [-1, 1]) s.tube([[k * 0.7, 0.7, 0], [k * 1.35, 1.1, 0], [k * 1.6, 1.8, 0], [k * 1.35, 2.35, 0]], [0.25, 0.2, 0.13, 0.03], C.cream, { seg: 9, smooth: 8 });
    if (s.mid) s.blob(0, 0.95, 0, [0.75, 0.3, 0.6], moss, { seed: 9, detail: 1 });
  });
  s.grounded(0.8);
}

