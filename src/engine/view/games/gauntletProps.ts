import * as THREE from 'three';
import { darker, lighter, metal } from '../../../models/kit/paint';
import { propShape } from '../../../models/fine/props';
import { TILE } from '../../../models/fine/tiles';
import type { Sculpt, V3 } from '../../../models/kit/sculpt';
import type { Structure } from '../../../models/world/structure';
import {
  BALL, BOUNCERS, BRIDGE, bridgeY, DECK, FISH, GAP, gapAt, HALF, LANE, laneAt, LANES, MALLETS, SEA, SLOPE, START, STEEP, STRETCHES, TOP,
} from '../../games/gauntlet/course';
import { ENGINE, WHEEL } from '../../games/gauntlet/fortress';
import { BELL } from '../../games/gauntlet/gauntlet';

/** What the gauntlet is made of. East is x, the way out to sea is z, and the start line is at 0. Everything is in metres, where it stands. */

const CREAM = 0xf8ecd2, CORAL = 0xf0604d, TEAL = 0x22a7a0, SUN = 0xf9c22e, PLUM = 0x9a4fb0, SKY = 0x4aa8e0, WHITE = 0xfdfaf2, TIMBER = 0xb77b46, DARK = 0x7a4f2d, ROPE = 0xe6cf9a, GOLD = metal(0xf3b52a, 0.6), STEEL = metal(0x8fa0ac, 0.5), INK = 0x23232b;
const [mallets, fish, bridges, bouncers, slope] = STRETCHES;

/** Padded vinyl and planks. */
const shape = (build: (s: Structure) => void, lod: 0 | 1 = 0) => propShape(build, lod, { other: TILE.canvas });

/** A fat inflated roll from one place to another along x or z, welded together from pieces, with a strap round every seam. */
function roll(s: Sculpt, a: V3, b: V3, r: number, paint: number) {
  s.tube([a, b], r, paint, { seg: 12 });
  const along = b[0] - a[0] || b[2] - a[2], n = Math.max(1, Math.round(Math.abs(along) / 3.6)), side = b[0] !== a[0];
  for (let i = 0; i <= n; i++) {
    const t = Math.min(0.995, Math.max(0.005, i / n)), at: V3 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    s.at(...at, () => {
      s.lathe(0, -0.09, 0, [[r * 0.96, 0], [r * 1.045, 0.03], [r * 1.045, 0.15], [r * 0.96, 0.18]], darker(paint, 0.22), { seg: 9, smooth: true });
      // The valve that somebody blows it up through every morning.
      if (i % 2) s.at(0, 0.45, 0, () => s.at(0, 0, 0, () => { s.cyl(0, r * 0.97, 0, 0.09, 0.075, 0.08, WHITE, { seg: 6, bevel: 0 }); s.cyl(0, r * 0.97 + 0.07, 0, 0.05, 0.05, 0.05, INK, { seg: 5, bevel: 0 }); }, { rz: side ? -Math.PI / 2 : 0, rx: side ? 0 : Math.PI / 2 }));
    }, side ? { rz: Math.PI / 2 } : { rx: Math.PI / 2 });
  }
}

/** Welded seams across a deck, every so many metres along z. */
function seams(s: Sculpt, x: number, wide: number, from: number, to: number, y = DECK) {
  const n = Math.max(1, Math.round((to - from) / 1.7));
  for (let i = 1; i < n; i++) s.box(x, y - 0.03, from + ((to - from) * i) / n, wide, 0.042, 0.05, darker(CREAM, 0.13), { bevel: 0 });
}

/** A float right across the course, with fat rolls round its edge. */
function float(s: Sculpt, from: number, to: number, paint: number) {
  const long = to - from, middle = (from + to) / 2;
  s.box(0, DECK - 0.5, middle, HALF * 2, 0.5, long, CREAM, { bevel: 0.05 });
  for (const z of [from + 0.02, to - 0.02]) roll(s, [-HALF, DECK - 0.42, z], [HALF, DECK - 0.42, z], 0.38, paint);
  seams(s, 0, HALF * 2 - 0.7, from + 0.75, to - 0.75);
  for (const x of [-HALF, HALF]) roll(s, [x, DECK - 0.36, from], [x, DECK - 0.36, to], 0.46, paint);
  // A broad stripe along both edges, flat enough to walk over.
  for (const z of [from + 0.55, to - 0.55]) s.box(0, DECK - 0.02, z, HALF * 2 - 0.6, 0.035, 0.35, paint, { bevel: 0 });
}

/** An arrow lying on the deck, pointing out to sea. */
function arrow(s: Sculpt, x: number, z: number, paint: number, y = DECK) {
  for (const side of [-1, 1]) s.at(x + side * 0.42, y - 0.02, z, () => s.box(0, 0, 0, 0.32, 0.036, 1.25, paint, { bevel: 0 }), { ry: -side * 0.75 });
}

function checkers(s: Sculpt, z: number, y: number) {
  const size = 0.55, n = Math.floor((HALF * 2 - 0.6) / size);
  for (let i = 0; i < n; i++) for (const row of [0, 1]) s.box((i - (n - 1) / 2) * size, y - 0.02, z + row * size, size, 0.038, size, (i + row) % 2 ? 0x2b2b33 : WHITE, { bevel: 0 });
}

/** A post that stands in the sea. */
const post = (s: Sculpt, x: number, z: number, top: number, paint: number, r = 0.2) => s.cyl(x, -2.4, z, r * 1.1, r, top + 2.4, paint, { seg: 9 });

/** Everything that never moves. */
export function courseShape(): THREE.BufferGeometry {
  return shape((s) => {
    float(s, START.from, START.to, TEAL);
    float(s, mallets.to, mallets.rest, CORAL);
    float(s, fish.to, fish.rest, TEAL);
    float(s, bridges.to, bridges.rest, SUN);
    float(s, bouncers.to, bouncers.rest, PLUM);
    checkers(s, -1.15, DECK);
    // The ramp up from the sand, with a railing of rope.
    s.at(0, -0.36, START.from - 1.6, () => s.box(0, -0.12, 0, 9, 0.2, 4.4, TIMBER), { rx: -0.19 });
    for (let i = 0; i < 6; i++) s.at(0, -0.36, START.from - 1.6, () => s.box(0, 0.05, -1.8 + i * 0.72, 8.8, 0.07, 0.12, DARK, { bevel: 0 }), { rx: -0.19 });
    for (let lane = 0; lane < LANES; lane++) {
      const x = laneAt(lane);
      // The mallets: a plain float, with a red and white band wherever one comes past.
      s.box(x, DECK - 0.5, (mallets.from + mallets.to) / 2, LANE * 2, 0.5, mallets.to - mallets.from + 0.6, CREAM, { bevel: 0.05 });
      for (const side of [-1, 1]) roll(s, [x + side * LANE, DECK - 0.34, 0.2], [x + side * LANE, DECK - 0.34, mallets.to - 0.2], 0.3, CORAL);
      seams(s, x, LANE * 2 - 0.5, mallets.from, mallets.to);
      for (const z of MALLETS.rows) for (let k = 0; k < 7; k++) s.box(x - LANE + 0.35 + k * 0.58, DECK - 0.02, z, 0.58, 0.036, MALLETS.round * 2, k % 2 ? CORAL : WHITE, { bevel: 0 });
      arrow(s, x, 1.6, SUN);
      arrow(s, x, 6.6, SUN);
      arrow(s, x, 12.1, SUN);
      // The fish: a narrow walk, and round pads for them to spin on, a little higher so that the two never flicker.
      s.box(x, DECK - 0.5, (fish.from + fish.to) / 2, 2.8, 0.46, fish.to - fish.from + 0.6, WHITE, { bevel: 0.05 });
      FISH.floats.forEach((z, i) => {
        s.lathe(x, DECK - 0.62, z, [[0, 0], [FISH.round + 0.1, 0], [FISH.round + 0.32, 0.3], [FISH.round, 0.62], [0, 0.62]], i ? SKY : TEAL, { seg: 30, smooth: true });
        // Wedges welded together, and a rope to climb out by.
        for (let k = 0; k < 10; k++) s.at(x, DECK - 0.022, z, () => s.box(0, 0, FISH.round / 2, 0.05, 0.034, FISH.round - 0.1, darker(i ? SKY : TEAL, 0.2), { bevel: 0 }), { ry: k * 0.628 });
        for (let k = 0; k < 10; k++) { const a = k * 0.628 + 0.314, d = FISH.round + 0.3, e = (q: number, dy: number): V3 => [x + Math.sin(a + q) * (d + (dy ? 0.05 : 0)), DECK - 0.28 - dy, z + Math.cos(a + q) * (d + (dy ? 0.05 : 0))]; s.tube([e(-0.3, 0), e(0, 0.24), e(0.3, 0)], 0.04, ROPE, { seg: 3, smooth: 4, caps: 'none' }); }
        s.lathe(x, DECK - 0.01, z, [[FISH.round - 0.5, 0], [FISH.round - 0.5, 0.025], [FISH.round - 0.8, 0.025], [FISH.round - 0.8, 0]], WHITE, { seg: 40 });
        for (let k = 0; k < 5; k++) s.lathe(x, DECK + k * 0.34, z, [[0.36 - k * 0.022, 0], [0.385 - k * 0.022, 0.05], [0.36 - k * 0.022, 0.29], [0.33 - k * 0.022, 0.34]], k % 2 ? WHITE : CORAL, { seg: 12, smooth: true });
        s.lathe(x, DECK + 1.62, z, [[0.24, 0], [0.31, 0.04], [0.31, 0.1], [0.24, 0.14]], ROPE, { seg: 10, smooth: true });
        s.ball(x, DECK + 1.95, z, 0.34, SUN, { seg: 14 });
      });
      // The bridges hang between these.
      for (const z of [bridges.from - 0.15, bridges.to + 0.15]) for (const side of [-1, 1]) {
        s.cyl(x + side * 1.12, DECK - 0.1, z, 0.13, 0.11, 1.35, DARK, { seg: 8 });
        s.ball(x + side * 1.12, DECK + 1.32, z, 0.18, SUN, { seg: 8 });
      }
      // Every bouncer sits in a ring of its own.
      for (const z of BOUNCERS.at) s.lathe(x, SEA - 0.35, z, [[1.15, 0], [1.62, 0.1], [1.7, 0.4], [1.42, 0.62], [1.15, 0.5]], SUN, { seg: 24, smooth: true });
      arrow(s, x, bouncers.to + 3, WHITE);
      arrow(s, x, mallets.to + 2.5, WHITE);
      arrow(s, x, fish.to + 2.5, WHITE);
      arrow(s, x, bridges.to + 2.5, WHITE);
    }
    // The gantries that the mallets hang from.
    for (const z of MALLETS.rows) {
      // From one tower of the fortress to the other.
      s.box(0, MALLETS.pivot + 0.12, z, ENGINE.u * 2 - ENGINE.deep + 0.4, 0.32, 0.36, TEAL);
      for (const gap of [2, 5]) {
        const x = gapAt(gap) + GAP / 2 - 0.24;
        post(s, x, z, MALLETS.pivot + 0.2, TEAL, 0.14);
        s.ball(x, MALLETS.pivot + 0.6, z, 0.24, SUN, { seg: 10 });
      }
      for (let lane = 0; lane < LANES; lane++) s.cyl(laneAt(lane), MALLETS.pivot - 0.2, z, 0.32, 0.32, 0.4, STEEL, { seg: 10 });
    }
    hillside(s);
    summit(s);
  });
}

/** What the butter lies on: broad steps of colour, on a scaffold. */
function hillside(s: Sculpt) {
  const long = (SLOPE.to - SLOPE.from) / Math.cos(STEEP), n = 8;
  s.at(0, DECK, SLOPE.from, () => {
    for (let i = 0; i < n; i++) s.box(0, -0.5, ((i + 0.5) * long) / n, HALF * 2, 0.5, long / n + 0.01, i % 2 ? SKY : WHITE, { bevel: 0 });
    for (const x of [-HALF - 0.1, HALF + 0.1]) s.tube([[x, 0.1, 0], [x, 0.1, long]], 0.5, SUN, { seg: 10 });
  }, { rx: -STEEP });
  for (let k = 0; k <= 5; k++) {
    const z = SLOPE.from + 1.6 + k * 3.1, top = Math.min(TOP, DECK + ((z - SLOPE.from) / (SLOPE.to - SLOPE.from)) * SLOPE.high) - 0.5;
    for (const x of [-HALF + 0.6, -HALF / 2, 0, HALF / 2, HALF - 0.6]) post(s, x, z, top, k % 2 ? TIMBER : DARK, 0.17);
    if (k) for (const x of [-HALF + 0.6, HALF - 0.6]) s.tube([[x, -0.4, z - 3.1], [x, top - 0.1, z]], 0.09, DARK, { seg: 6 });
  }
}

/** The top, with the bell and the butter it all came from. */
function summit(s: Sculpt) {
  const from = slope.to, to = slope.rest, middle = (from + to) / 2;
  s.box(0, TOP - 0.55, middle, HALF * 2, 0.55, to - from, CREAM, { bevel: 0.05 });
  roll(s, [-HALF, TOP - 0.4, to], [HALF, TOP - 0.4, to], 0.46, SUN);
  seams(s, 0, HALF * 2 - 0.7, from + 1.7, to - 0.5, TOP);
  for (const x of [-HALF, HALF]) roll(s, [x, TOP - 0.36, from], [x, TOP - 0.36, to], 0.46, SUN);
  checkers(s, from + 0.45, TOP);
  for (const x of [-HALF + 0.6, -HALF / 2, 0, HALF / 2, HALF - 0.6]) for (const z of [from + 2, to - 1]) post(s, x, z, TOP - 0.5, TIMBER, 0.2);
  // The bell hangs in a golden arch.
  for (const side of [-1, 1]) {
    s.cyl(side * 2.3, TOP, BELL.s, 0.42, 0.3, 4.9, CORAL, { seg: 12 });
    for (const y of [0.9, 2.1, 3.3]) s.cyl(side * 2.3, TOP + y, BELL.s, 0.42 - y * 0.02, 0.42 - y * 0.024, 0.42, WHITE, { seg: 12 });
    s.ball(side * 2.3, TOP + 5.2, BELL.s, 0.5, GOLD, { seg: 12 });
  }
  s.tube([[-2.3, TOP + 4.8, BELL.s], [-1.3, TOP + 5.7, BELL.s], [0, TOP + 6, BELL.s], [1.3, TOP + 5.7, BELL.s], [2.3, TOP + 4.8, BELL.s]], 0.26, GOLD, { seg: 10, smooth: 16 });
  s.slab(0, TOP + 7, BELL.s, Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5, r = i % 2 ? 0.45 : 1.05; return [Math.sin(a) * r, Math.cos(a) * r] as const; }), 0.3, GOLD);
  // Butter by the metre, and a knife stuck in it.
  for (const side of [-1, 1]) s.at(side * 13, TOP, BELL.s + 1, () => {
    s.box(0, 0, 0, 8.4, 0.16, 3.4, SKY, { bevel: 0.06 });
    s.box(0, 0.16, 0, 7, 2.3, 2.5, 0xffdf6b, { bevel: 0.18 });
    s.box(side * 3.9, 0.16, 0, 0.7, 2.2, 2.4, 0xffe68a, { bevel: 0.14, lean: [side * 0.6, 0] });
    s.at(-side * 1.5, 2.1, 0, () => {
      s.box(0, 0, 0, 0.95, 2.6, 0.12, 0xdfe7ec, { bevel: 0.04, taper: [0.8, 1] });
      s.cyl(0, 2.5, 0, 0.22, 0.3, 2.2, CORAL, { seg: 10 });
    }, { rz: side * 0.22 });
  }, { ry: side * 0.12 });
}

/** Hangs from its axle at 0. */
export const malletShape = () => shape((s) => {
  const r = MALLETS.round, half = MALLETS.long / 2, low = -MALLETS.handle;
  s.cyl(0, low, 0, 0.17, 0.13, MALLETS.handle, TIMBER, { seg: 12 });
  s.cyl(0, -0.5, 0, 0.19, 0.17, 0.34, STEEL, { seg: 12, bevel: 0.03 });
  // Rope round the foot of the handle.
  for (let i = 0; i < 5; i++) s.lathe(0, low + r + 0.06 + i * 0.1, 0, [[0.14, 0], [0.215, 0.025], [0.215, 0.075], [0.14, 0.1]], ROPE, { seg: 8, smooth: true });
  s.at(0, low, 0, () => {
    // Stuffed, so it bulges a little between the straps.
    s.lathe(0, -half, 0, [[0, 0], [r * 0.9, 0.02], [r, 0.12], [r * 1.045, half * 0.5], [r * 1.05, half], [r * 1.045, half * 1.5], [r, half * 2 - 0.12], [r * 0.9, half * 2 - 0.02], [0, half * 2]], CORAL, { seg: 22, smooth: true });
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + 0.39; s.tube([[Math.sin(a) * r, -half + 0.3, Math.cos(a) * r], [Math.sin(a) * r * 1.052, 0, Math.cos(a) * r * 1.052], [Math.sin(a) * r, half - 0.3, Math.cos(a) * r]], 0.02, darker(CORAL, 0.28), { seg: 3, smooth: 5 }); }
    for (const e of [-1, 1]) {
      s.lathe(0, e * half - (e > 0 ? 0.3 : 0.03), 0, [[r * 0.98, 0], [r + 0.09, 0.05], [r + 0.11, 0.165], [r + 0.09, 0.28], [r * 0.98, 0.33]], WHITE, { seg: 22, smooth: true });
      // The end: a pad with a star of stitches, worn where it has hit people.
      s.at(0, e * (half + 0.005), 0, () => {
        s.lathe(0, 0, 0, [[r + 0.02, 0], [r * 0.86, 0.07], [r * 0.45, 0.12], [0, 0.13]], CREAM, { seg: 18, smooth: true });
        s.lathe(0, 0.075, 0, [[r * 0.8, 0], [r * 0.79, 0.03], [r * 0.72, 0.04], [r * 0.7, 0.01]], CORAL, { seg: 18 });
        s.ball(0, 0.125, 0, [0.11, 0.045, 0.11], GOLD, { seg: 8 });
      }, { rx: e > 0 ? 0 : Math.PI });
    }
  }, { rz: Math.PI / 2 });
  // A cross face, looking at whoever comes.
  for (const side of [-1, 1]) {
    s.ball(side * 0.27, low + 0.15, -r * 0.98, [0.2, 0.23, 0.11], WHITE, { seg: 11 });
    s.ball(side * 0.22, low + 0.11, -r * 0.98 - 0.085, [0.1, 0.115, 0.05], INK, { seg: 8 });
    s.ball(side * 0.25, low + 0.16, -r * 0.98 - 0.125, 0.026, WHITE, { seg: 4 });
    s.tube([[side * 0.04, low + 0.26, -r - 0.1], [side * 0.3, low + 0.41, -r - 0.07], [side * 0.55, low + 0.55, -r * 0.86]], [0.05, 0.07, 0.035], INK, { seg: 5, smooth: 5 });
  }
  s.ball(0, low - 0.3, -r * 0.97, [0.32, 0.14, 0.09], INK, { seg: 11 });
  for (let i = 0; i < 4; i++) for (const e of [1, -1]) s.box(-0.195 + i * 0.13, low - 0.3 + e * 0.052, -r * 0.97 - 0.06, 0.115, 0.075, 0.05, WHITE, { bevel: 0.015, round: 1, centre: true });
});

/** Two of them, held by the tail on a pole at 0. The first one points out to sea. */
export const fishShape = () => shape((s) => {
  s.lathe(0, 0.6, 0, [[0.36, 0], [0.45, 0.04], [0.45, 0.38], [0.36, 0.42]], SUN, { seg: 12, smooth: true });
  for (const [turn, body, belly] of [[0, SKY, 0xd9f1fb], [Math.PI, 0xf58a3c, 0xffe3c0]] as const) s.at(0, 0.62, 0, () => {
    // Bent like a fish that would rather be somewhere else.
    const bend = (z: number) => 0.16 * Math.sin(z * 2.1), dark = darker(body, 0.2);
    const thick = (z: number) => { const line = [[0.3, 0.13], [0.8, 0.15], [1.3, 0.34], [1.9, 0.46], [2.5, 0.36], [2.86, 0.16]]; for (let i = 1; i < line.length; i++) if (z <= line[i][0]) { const [a, p] = line[i - 1], [b, q] = line[i], k = (z - a) / (b - a); return p + (q - p) * (k * k * (3 - 2 * k)); } return 0.16; };
    s.tube([[0, 0.15, 0.3], [bend(0.8), 0.08, 0.8], [bend(1.3), 0, 1.3], [bend(1.9), -0.05, 1.9], [bend(2.5), -0.04, 2.5], [bend(2.86), 0, 2.86]], [0.13, 0.15, 0.34, 0.46, 0.36, 0.16], body, { seg: 13, smooth: 16, shade: [0.9, 1.05] });
    s.tube([[bend(1.1), -0.13, 1.1], [bend(1.9), -0.2, 1.9], [bend(2.62), -0.13, 2.62]], [0.2, 0.35, 0.2], belly, { seg: 10, smooth: 8 });
    // Scales in rows that overlap from the head to the tail.
    for (let i = 0; i < 9; i++) for (let k = -2; k <= 2; k++) {
      const z = 0.85 + i * 0.155, a = (k + (i % 2) / 2) * 0.46, r = thick(z) + 0.004, y = z > 1.3 ? -0.05 * Math.min(1, (z - 1.3) / 0.6) : 0.08 * ((1.3 - z) / 0.5);
      s.at(bend(z) + Math.sin(a) * r, y + Math.cos(a) * r, z, () => s.ball(0, 0, 0, [0.03 + r * 0.24, 0.022, 0.12], (i + k) % 2 ? dark : lighter(body, 0.12), { seg: 5, to: 0.5 }), { rz: -a, rx: 0.2 });
    }
    // Fins with rays in them.
    const fin = (spread: number, long: number, n: number, paint: number, back = 0.35) => s.cloth(n * 2, 1, (u, v) => { const a = (u - 0.5) * spread, l = v * long * (Math.round(u * n * 2) % 2 ? 0.88 : 1); return [Math.sin(a) * l, Math.cos(a) * l, (Math.round(u * n * 2) % 2 ? 0.035 : 0) - v * back * long * 0.2] as V3; }, paint, { back: darker(paint, 0.15) });
    s.at(0, 0.12, 0.66, () => { for (const e of [1, -1]) s.at(0, 0, 0, () => fin(1.0, 0.78, 6, dark), { rz: e * 1.1 }); }, { ry: Math.PI });
    s.at(bend(1.75), 0.3, 1.72, () => s.at(0, 0, 0, () => fin(1.5, 0.52, 7, belly), { ry: Math.PI / 2 }), { rx: -0.25 });
    for (const side of [-1, 1]) {
      s.at(bend(2.05) + side * 0.4, -0.1, 2.02, () => fin(1.0, 0.46, 5, dark), { rz: side * -1.9, rx: -0.5 });
      // Gills, and eyes that have seen the mallets from below.
      for (let i = 0; i < 2; i++) s.tube([[bend(2.2) + side * 0.36, 0.2, 2.2 - i * 0.09], [bend(2.2) + side * 0.445, 0, 2.17 - i * 0.09], [bend(2.2) + side * 0.35, -0.22, 2.2 - i * 0.09]], 0.018, dark, { seg: 3, smooth: 5 });
      s.ball(bend(2.45) + side * 0.27, 0.15, 2.47, 0.165, WHITE, { seg: 11 });
      s.ball(bend(2.5) + side * 0.375, 0.16, 2.54, 0.085, INK, { seg: 8 });
      s.ball(bend(2.5) + side * 0.43, 0.2, 2.58, 0.024, WHITE, { seg: 4 });
      s.ball(bend(2.45) + side * 0.27, 0.165, 2.46, 0.182, dark, { seg: 9, from: 0, to: 0.36 });
    }
    s.lathe(bend(2.9), 0, 2.9, [[0.06, -0.06], [0.17, -0.03], [0.185, 0.0], [0.17, 0.03], [0.06, 0.06]], 0xe8506a, { seg: 9, smooth: true });
    s.ball(bend(2.9), 0, 2.9, [0.09, 0.07, 0.09], 0x7a1f33, { seg: 6 });
  }, { ry: turn });
});

/** Hangs along its lane. 0 is the height of the deck, so that it turns over round that line. */
export const bridgeShape = () => shape((s) => {
  const { from, to } = bridges, n = 26, sag = (z: number) => bridgeY(z) - DECK;
  for (let i = 0; i < n; i++) {
    const z = from + ((i + 0.5) * (to - from)) / n;
    s.at(0, sag(z), z, () => s.box(0, -0.12, 0, BRIDGE.half * 2 + 0.18, 0.12, 0.5, [TIMBER, 0xc98d55, 0xa86c3a][i % 3], { bevel: 0.03 }), { ry: ((i * 37) % 7 - 3) * 0.018 });
  }
  const line = (x: number, up: number, dip: number): V3[] => Array.from({ length: 9 }, (_, i) => { const z = from + (i * (to - from)) / 8; return [x, sag(z) * (1 + dip) + up, z] as V3; });
  for (const side of [-1, 1]) {
    s.tube(line(side * (BRIDGE.half + 0.12), 1.05, 0.5), 0.055, ROPE, { seg: 6 });
    s.tube(line(side * (BRIDGE.half + 0.02), -0.08, 0), 0.06, ROPE, { seg: 6 });
    for (let i = 1; i < 12; i++) { const z = from + (i * (to - from)) / 12; s.tube([[side * (BRIDGE.half + 0.04), sag(z) - 0.05, z], [side * (BRIDGE.half + 0.12), sag(z) * 1.5 + 1.05, z]], 0.03, ROPE, { seg: 5 }); }
  }
});

/** A big red ball with a face, looking back at whoever dares. The middle is at 0. */
export const bouncerShape = () => shape((s) => {
  const r = BOUNCERS.round, red = 0xe8392f, on = (a: number, y: number, out = 1): V3 => { const w = Math.sqrt(Math.max(0, 1 - y * y)); return [Math.sin(a) * w * r * out, y * r * out, -Math.cos(a) * w * r * out]; };
  s.ball(0, 0, 0, r, { c: red, shine: 0.25 }, { seg: 24, shade: [0.82, 1.08] });
  // Its seams, and the cap that it is blown up through.
  for (let k = 0; k < 10; k++) { const a = (k + 0.5) * 0.628; s.tube(Array.from({ length: 9 }, (_, i) => on(a, -0.4 + i * 0.165, 1.001)), 0.018, darker(red, 0.25), { seg: 3 }); }
  s.lathe(0, 0, 0, [[r * 0.38, r * 0.93], [r * 0.37, r * 0.955], [r * 0.2, r * 1.0], [0, r * 1.012]], WHITE, { seg: 16, smooth: true });
  s.cyl(0, r * 1.0, 0, 0.09, 0.075, 0.07, INK, { seg: 6 });
  for (const side of [-1, 1]) {
    s.ball(side * 0.42, 0.42, -r * 0.88, [0.28, 0.34, 0.15], WHITE, { seg: 12 });
    s.ball(side * 0.35, 0.37, -r * 0.88 - 0.125, [0.13, 0.165, 0.06], INK, { seg: 9 });
    s.ball(side * 0.4, 0.45, -r * 0.88 - 0.17, 0.04, WHITE, { seg: 5 });
    s.tube([on(side * 0.1, 0.38, 1.06), on(side * 0.38, 0.52, 1.08), on(side * 0.66, 0.58, 1.03)], [0.06, 0.09, 0.04], darker(red, 0.45), { seg: 6, smooth: 5 });
    s.ball(...on(side * 0.72, -0.02, 0.985), [0.16, 0.12, 0.08], 0xff7a62, { seg: 8 });
  }
  // It grins. That should have been a warning.
  s.at(0, -0.3, 0, () => {
    s.cloth(10, 2, (u, v) => { const a = (u - 0.5) * 1.05, dip = 1 - (2 * u - 1) ** 2; return on(a, (-0.02 - dip * (0.04 + v * 0.24)) / r + 0.02, 1.012) as V3; }, 0x4a1015);
    for (let i = 0; i < 6; i++) { const a = -0.34 + i * 0.136, dip = 1 - (a / 0.525) ** 2, p = on(a, (-0.04 - dip * 0.04) / r, 1.02); s.at(p[0], p[1] - 0.04, p[2], () => s.box(0, 0, 0, 0.13, 0.1, 0.05, WHITE, { bevel: 0.025, centre: true }), { ry: -a }); }
  });
});

export const ballShape = () => shape((s) => {
  // Six wedges, two white caps.
  const paints = [CORAL, WHITE, SKY, WHITE, SUN, WHITE], step = (Math.PI * 2) / 6, rim = Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI; return [Math.sin(a) * BALL.round, -Math.cos(a) * BALL.round] as const; });
  paints.forEach((p, i) => s.lathe(0, 0, 0, rim, p, { seg: 7, arc: step, from: i * step, smooth: true }));
  for (const side of [-1, 1]) s.ball(0, side * BALL.round * 0.97, 0, [0.2, 0.06, 0.2], WHITE, { seg: 8 });
});

/** Hangs from 0. */
export const bellShape = () => shape((s) => {
  s.cyl(0, -0.35, 0, 0.1, 0.1, 0.4, STEEL, { seg: 8 });
  s.lathe(0, -2.35, 0, [[1.02, 0], [1.2, 0.02], [1.16, 0.22], [0.9, 0.5], [0.78, 1.2], [0.6, 1.75], [0.25, 2], [0, 2.02]], GOLD, { seg: 24, smooth: true });
  s.lathe(0, -2.35, 0, [[1.02, 0], [0.7, 0.9], [0, 1.6]], 0xa06a12, { seg: 20 });
  s.ball(0, -2.42, 0, 0.27, STEEL, { seg: 12 });
});

/** Stands at 0 and closes a lane. */
export const barrierShape = () => shape((s) => {
  for (const side of [-1, 1]) s.cyl(side * 1.8, 0, 0, 0.12, 0.1, 1.15, WHITE, { seg: 8 });
  for (const y of [0.45, 0.88]) for (let k = 0; k < 8; k++) s.box(-1.75 + k * 0.5, y, 0, 0.5, 0.24, 0.1, k % 2 ? CORAL : WHITE, { bevel: 0.02 });
});

/** Stands at 0 across a lane, until the start. Then it goes down into the water. */
export const gateShape = () => shape((s) => {
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 0.64;
    for (let k = 0; k < 3; k++) s.cyl(x, k * 0.45, 0, 0.1, 0.1, 0.45, k % 2 ? WHITE : CORAL, { seg: 8, bevel: 0 });
    s.cyl(x, 1.35, 0, 0.13, 0.01, 0.34, SUN, { seg: 8 });
  }
  for (const y of [0.32, 1.02]) s.box(0, y, 0, 4.1, 0.13, 0.09, TIMBER, { bevel: 0.03 });
});

/** The big wheel on an engine tower, with its axle along z and the crank that the octopus holds. */
export const wheelShape = () => shape((s) => {
  const { round, crank } = WHEEL;
  s.at(0, 0, 0, () => {
    s.lathe(0, -0.22, 0, [[round - 0.55, 0], [round, 0], [round, 0.44], [round - 0.55, 0.44], [round - 0.55, 0]], SUN, { seg: 28 });
    s.cyl(0, -0.35, 0, 0.55, 0.55, 0.75, CORAL, { seg: 14 });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; s.at(Math.sin(a) * (round + 0.16), 0, Math.cos(a) * (round + 0.16), () => s.box(0, -0.2, 0, 0.52, 0.4, 0.55, SUN, { bevel: 0.08, taper: 0.9 }), { ry: a }); }
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; s.at(0, 0, 0, () => s.box(0, -0.12, round * 0.42, 0.34, 0.26, round * 0.84, GOLD, { bevel: 0.05 }), { ry: a }); }
  }, { rx: Math.PI / 2 });
  s.at(0, crank, 0, () => { s.cyl(0, 0, 0, 0.2, 0.2, 1.3, STEEL, { seg: 14 }); s.ball(0, 1.35, 0, 0.32, CORAL, { seg: 18 }); }, { rx: Math.PI / 2 });
});

/** A pennant on its pole. It turns round the pole. */
export const flagShape = () => shape((s) => {
  s.cyl(0, 0, 0, 0.08, 0.06, 4, WHITE, { seg: 7 });
  s.ball(0, 4.05, 0, 0.13, GOLD, { seg: 8 });
  s.cloth(8, 2, (u, v) => [0.05 + u * 1.9, 3.85 - v * 1.1 * (1 - u) - u * 0.55, 0.16 * Math.sin(u * 5)], WHITE);
});

/** Where the flags stand, with their colour. */
export const FLAGS: { u: number; y: number; s: number; color: number }[] = [
  ...[-15, -8].flatMap((s) => [-HALF, HALF].map((u) => ({ u, y: DECK, s }))),
  ...STRETCHES.slice(0, 4).flatMap(({ to, rest }) => [-HALF, HALF].map((u) => ({ u, y: DECK, s: (to + rest) / 2 }))),
  ...[-HALF + 0.4, -8, -4.4, 4.4, 8, HALF - 0.4].map((u) => ({ u, y: TOP, s: slope.rest - 0.5 })),
].map((f, i) => ({ ...f, color: [CORAL, SUN, TEAL, PLUM, SKY][i % 5] }));

/** The butter: a sheet just above the slope. `uv` is metres across and metres up it. */
export function butterShape(): THREE.BufferGeometry {
  const long = SLOPE.to - SLOPE.from - 0.5, g = new THREE.PlaneGeometry(HALF * 2 - 0.9, long, 60, 24).rotateX(-Math.PI / 2), at = g.getAttribute('position'), uv = g.getAttribute('uv');
  for (let i = 0; i < at.count; i++) {
    const z = at.getZ(i) + SLOPE.from + 0.4 + long / 2, x = at.getX(i);
    const up = z - SLOPE.from;
    uv.setXY(i, x, up);
    at.setXYZ(i, x, DECK + up * Math.tan(STEEP) + 0.05 + 0.03 * Math.sin(x * 1.3 + z) * Math.cos(z * 1.7 - x * 0.6), z);
  }
  g.computeVertexNormals();
  return g;
}
