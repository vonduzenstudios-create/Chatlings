import { BAY, GAP, GATEHOUSE, RING, RING_ROWS, RING_TOP } from '../../engine/games/bulls/ring';
import { C, darker, Glow, lit, metal, type Paint } from '../kit/paint';
import { Motion, type Sculpt, type V2, type V3 } from '../kit/sculpt';

/**
 * The Bullring: a round of red and yellow arches in slices that stand side by side, and the gatehouse, on which a bull as
 * tall as a church leans over the wall to see who is coming, with its hooves on the parapet and a daisy in its mouth.
 */

const RED = 0xc8402c, YELLOW = 0xf2bb3f, WALL = 0xf6e7c6, TILE = 0xb9593f, SHADE = 0x6a3527;
/** Metres from the middle of the ring to the middle of a slice, and of the gatehouse. */
export const BAY_MIDDLE = 20.4;
export const GATE_MIDDLE = 23;

/** A round arch of red and yellow stones on two pillars, in the x-y plane. `x` is its middle, `w` its opening, `y` where the pillars stand, and `spring` how high they are. */
function arch(s: Sculpt, x: number, y: number, z: number, w: number, spring: number, thick: number, deep: number, back?: Paint) {
  const n = s.fine ? 11 : s.mid ? 7 : 5, r = w / 2;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI, b = ((i + 1) / n) * Math.PI;
    const p = (k: number, d: number): V2 => [Math.cos(k) * d, spring + Math.sin(k) * d];
    s.slab(x, y, z, [p(a, r), p(a, r + thick), p(b, r + thick), p(b, r)], deep, i % 2 ? YELLOW : RED, { bevel: 0 });
  }
  for (const k of [-1, 1]) {
    s.box(x + k * (r + thick / 2), y, z, thick, spring, deep, WALL, { bevel: 0 });
    if (s.mid) s.box(x + k * (r + thick / 2), y + spring - 0.18, z, thick + 0.16, 0.2, deep + 0.14, YELLOW, { bevel: 0 });
  }
  if (back !== undefined) s.slab(x, y, z - Math.sign(z || 1) * deep * 0.2, [[-r, 0], [r, 0], ...Array.from({ length: 7 }, (_, i): V2 => [Math.cos((i / 6) * Math.PI) * r, spring + Math.sin((i / 6) * Math.PI) * r])], 0.06, back, { bevel: 0 });
}

/** The wall above a row of arches, with the round openings left out. */
function above(s: Sculpt, xs: number[], y: number, z: number, w: number, open: number, spring: number, thick: number, top: number, deep: number) {
  const r = open / 2 + thick, n = s.mid ? 6 : 3;
  for (const x of xs) for (const k of [-1, 1]) {
    // From the crown of each arch to halfway to the next.
    const edge = w / 2, line: V2[] = Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * (Math.PI / 2); return [k * Math.sin(a) * r, spring + Math.cos(a) * r]; });
    s.slab(x, y, z, [[0, top], ...line, [k * edge, spring], [k * edge, top]], deep, WALL, { bevel: 0 });
  }
}

/** One slice of the ring: the fence, the alley behind it, the seats and the arches. The sand is at -z. */
export function ringBay(s: Sculpt) {
  const M = BAY_MIDDLE, wide = (r: number) => r * BAY + 0.03, { fence, front, back, wall } = RING, { r, rows, deep, rise, y } = RING_ROWS;
  /** A piece in two halves, each a little turned, so that the ring comes out round. */
  const slab = (r0: number, r1: number, y0: number, y1: number, paint: Paint) => {
    for (const k of s.mid ? [-1, 1] : [0]) s.at(0, 0, -M, () => s.box(0, y0, (r0 + r1) / 2, wide((r0 + r1) / 2) / (k ? 2 : 1), y1 - y0, r1 - r0, paint, { bevel: 0 }), { ry: (k * BAY) / 4 });
  };
  // The fence that people jump over, with a step along its foot.
  slab(fence - 0.06, fence + 0.06, 0.12, 1.22, RED);
  slab(fence - 0.09, fence + 0.09, 0.78, 0.9, C.white);
  slab(fence - 0.14, fence + 0.1, 1.22, 1.3, darker(RED, 0.25));
  if (s.mid) for (const k of [-0.5, -0.17, 0.17, 0.5]) s.at(0, 0, -M, () => s.box(0, 0, fence, 0.16, 1.36, 0.2, darker(RED, 0.25), { bevel: 0 }), { ry: k * BAY });
  // The wall in front of the seats, and the seats.
  slab(front, front + 0.3, 0, 1.35, WALL);
  slab(front - 0.04, front + 0.36, 1.35, 1.5, RED);
  for (let i = 0; i < rows; i++) {
    const at = r + i * deep, up = y + i * rise;
    slab(at - deep / 2, at + deep / 2 + 0.01, 0, up, i % 2 ? 0xe9d5ae : 0xf1e0bd);
    if (s.mid || i % 2) slab(at + deep * 0.24, at + deep * 0.48, up, up + 0.28, i % 3 ? YELLOW : RED);
  }
  const deck = y + rows * rise;
  slab(r + (rows - 0.5) * deep, wall - 0.3, 0, deck, 0xe9d5ae);
  // Upstairs: an open gallery with two arches to either side.
  const inner = back + 0.35 - M, outer = wall - 0.3 - M, w2 = wide(back + 0.35) / 2, v2 = wide(wall - 0.3) / 2, high = RING_TOP - 1.7 - deck;
  arch2(inner, w2, 0.62);
  arch2(outer, v2, 0.7);
  function arch2(z: number, w: number, thick: number) {
    const open = w - thick * 2 + 0.02, spring = 2.35;
    for (const k of [-0.5, 0.5]) arch(s, k * w, deck, z, open, spring, thick, 0.6);
    above(s, [-0.5 * w, 0.5 * w], deck, z, w, open, spring, thick, high, 0.56);
  }
  if (s.mid) for (const k of [-0.5, 0.5]) { s.cyl(k * w2, deck + 3.3, (inner + outer) / 2, 0.02, 0.02, 1.2, C.ink, { seg: 4 }); s.ball(k * w2, deck + 3.2, (inner + outer) / 2, 0.26, lit(0xffc46b), { seg: 8 }); }
  // Downstairs, outside: one large arch with a door in it, and a small window on either side.
  const W = wide(wall), z = wall - M;
  arch(s, 0, 0, z, 3.1, 1.5, 0.75, 0.5, SHADE);
  slab(wall - 0.35, wall - 0.05, 0, deck, WALL);
  if (s.mid) {
    s.box(0, 0, z + 0.05, 1.5, 2.3, 0.12, C.woodDark, { bevel: 0.03 });
    s.ball(0, 2.75, z + 0.25, 0.17, lit(C.lampLight), { seg: 8 });
    for (const k of [-1, 1]) s.box(k * W * 0.385, 1.5, z - 0.02, 0.75, 1.3, 0.1, { c: 0x7a4a35, glow: Glow.window }, { bevel: 0 });
  }
  // Pillars between the slices, from the ground to the flags.
  for (const k of [-0.5, 0.5]) s.at(0, 0, -M, () => s.box(0, 0, wall + 0.05, 0.5, RING_TOP - 1.2, 0.9, YELLOW, { bevel: s.fine ? 0.05 : 0 }), { ry: k * BAY * 0.965 });
  slab(wall - 0.65, wall + 0.12, deck - 0.28, deck + 0.1, RED);
  // The cornice, a roof of tiles, and battlements like a crown.
  slab(back - 0.1, wall + 0.25, RING_TOP - 1.72, RING_TOP - 1.35, RED);
  slab(back + 0.05, wall + 0.1, RING_TOP - 1.35, RING_TOP - 1.05, TILE);
  for (const k of s.mid ? [-0.375, -0.125, 0.125, 0.375] : [-0.25, 0.25]) for (const at of [back + 0.25, wall - 0.12]) s.at(0, 0, -M, () => s.box(0, RING_TOP - 1.05, at, s.mid ? 1.15 : 2.2, 1.05, 0.34, WALL, { taper: [0.55, 1], bevel: 0 }), { ry: k * BAY });
  s.cyl(0, RING_TOP - 1, (inner + outer) / 2, 0.08, 0.06, 6, C.white, { seg: 6 });
  s.moving(Motion.flag, [0, RING_TOP + 4.2, (inner + outer) / 2], () => {
    for (const [i, c] of [RED, YELLOW, RED].entries()) s.box(1.35, RING_TOP + 3.4 + i * 0.5, (inner + outer) / 2, 2.6, 0.5, 0.04, c, { bevel: 0 });
  });
}

const HIDE = 0x6b4030, DARK = 0x4a2b22, MUZZLE = 0xf0d2b4, HORN = 0xf6ecd4;

/** The gatehouse with the bull on it. It looks at +z, out over the lane that the herd comes along. */
export function bullGate(s: Sculpt) {
  const M = GATE_MIDDLE, { half, from, to, top } = GATEHOUSE, open = RING.way, mid = (from + to) / 2 - M, deep = to - from, side = half - open;
  s.both(() => {
    s.box(open + side / 2, 0, mid, side, top - 1.2, deep, WALL, { bevel: 0.08 });
    // A round tower at each corner in front.
    s.cyl(half + 0.3, 0, to - 0.9 - M, 1.75, 1.55, top + 1.6, WALL, { seg: 18 });
    for (const [y, c] of [[2.2, RED], [3.3, YELLOW], [top - 1.4, RED]] as const) s.cyl(half + 0.3, y, to - 0.9 - M, 1.78, 1.76, 0.55, c, { seg: 18, bevel: 0.03 });
    s.cyl(half + 0.3, top + 1.6, to - 0.9 - M, 2.1, 0.1, 2.9, TILE, { seg: 18 });
    s.ball(half + 0.3, top + 4.6, to - 0.9 - M, 0.28, YELLOW, { seg: 8 });
    // The seats end here: a wall that climbs along with them.
    s.at(0, 0, -M, () => {
      s.at(0, 0, 0, () => s.slab(0, 0, 0, [[RING.front, 0], [RING.front, 2.2], [RING_ROWS.r + 0.2, 2.6], [RING.back, 6.4], [RING.back, RING_TOP - 1.1], [RING.wall, RING_TOP - 1.1], [RING.wall, 0]], 0.5, WALL, { bevel: 0.03 }), { ry: -Math.PI / 2 });
    }, { ry: GAP });
    s.box(half + 0.9, 0, 23.6 - M, 2.6, top, 3.4, WALL, { bevel: 0.05 });
    // From the gate to the fence round the sand.
    const a: V2 = [open + 0.05, from], b: V2 = [Math.sin(GAP) * RING.fence, Math.cos(GAP) * RING.fence], long = Math.hypot(b[0] - a[0], b[1] - a[1]), turn = Math.atan2(b[0] - a[0], b[1] - a[1]);
    s.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2 - M, () => { s.box(0, 0.12, 0, 0.12, 1.1, long, RED, { bevel: 0 }); s.box(0, 1.2, 0, 0.24, 0.1, long + 0.1, darker(RED, 0.25), { bevel: 0 }); s.box(0, 0.78, 0, 0.18, 0.12, long, C.white, { bevel: 0 }); }, { ry: turn });
    // The doors stand open, flat against the walls of the lane.
    s.box(open + 0.02, 0, to - M + 1.6, 0.24, 4.9, 3, C.woodDark, { bevel: 0.04 });
    if (s.mid) for (const y of [0.7, 2.4, 4.1]) s.box(open - 0.1, y, to - M + 1.6, 0.1, 0.22, 2.9, metal(0x5b6068, 0.5), { bevel: 0 });
    // Lanterns beside the way in, and a window the size of a person above them.
    if (s.mid) { s.box(open + side / 2, 3.2, to - M + 0.35, 0.12, 0.12, 0.7, C.ink, { bevel: 0 }); s.ball(open + side / 2, 2.9, to - M + 0.62, 0.3, lit(0xffc46b), { seg: 10 }); }
  });
  // The vault over the way through, striped to either end.
  for (const z of [from - M + 0.4, to - M - 0.25]) arch(s, 0, 0, z, open * 2, 2.75, 1.15, 1);
  const spring = 2.75, n = s.mid ? 12 : 6;
  s.slab(0, 0, mid, [[-open - 0.4, top - 1.2], [-open - 0.4, spring], ...Array.from({ length: n + 1 }, (_, i): V2 => { const a = Math.PI * (1 - i / n); return [Math.cos(a) * open, spring + Math.sin(a) * open]; }), [open + 0.4, spring], [open + 0.4, top - 1.2]], deep, WALL, { bevel: 0.02 });
  // The wall that it leans on.
  s.box(0, top - 1.25, mid, half * 2 + 0.6, 0.45, deep + 0.6, RED, { bevel: 0.06 });
  s.box(0, top - 0.8, to - M - 0.1, half * 2 + 0.2, 1.3, 0.8, WALL, { bevel: 0.05 });
  if (s.mid) for (let i = 0; i < 9; i++) s.box((i - 4) * 1.62, top - 0.5, to - M + 0.33, 0.8, 0.7, 0.12, i % 2 ? YELLOW : RED, { bevel: 0.03 });
  s.box(0, top - 0.8, from - M + 0.3, half * 2 + 0.2, 1, 0.6, WALL, { bevel: 0.05 });
  bull(s, top);
}

/** From the chest up. All of it is measured from the roof of the gatehouse. */
function bull(s: Sculpt, top: number) {
  const front = GATEHOUSE.to - GATE_MIDDLE;
  s.at(0, top - 0.8, 0.2, () => {
    // Shoulders, neck and the hump behind it.
    s.ball(0, 1.2, -0.6, [6.1, 5.1, 3.9], HIDE, { seg: 26, shade: [0.72, 1.05] });
    s.ball(0, 5.2, -0.9, [4.5, 4.1, 3.5], HIDE, { seg: 24 });
    // Curly hair on its chest.
    if (s.mid) for (let i = 0; i < 7; i++) s.blob((i - 3) * 1.15, 1.9 - Math.abs(i - 3) * 0.28, 2.75 - Math.abs(i - 3) * 0.3, 0.95, DARK, { seed: i, detail: 1 });
    s.both(() => {
      // A foreleg over the parapet, with a hoof as large as a car.
      s.tube([[4.2, 2.6, 0.6], [4.9, 3.1, 2.8], [4.7, 2.5, front - 0.6], [4.6, 0.7, front + 0.75]], [1.9, 1.6, 1.25, 1.15], HIDE, { seg: 14, smooth: 10 });
      s.cyl(4.6, -1.35, front + 0.8, 1.45, 1.15, 1.7, DARK, { seg: 16, flat: 0.85, bevel: 0.2 });
      s.box(4.6, -1.4, front + 1.95, 0.22, 1.7, 0.3, 0x2a1a16, { bevel: 0.04 });
    });
    // A red neckerchief, like everybody wears on the day, tied at the back for the people in the ring to see.
    const neck = (a: number, lift: number): V3 => [Math.sin(a) * 4.05, 7 + Math.cos(a) * 0.55 + lift, -0.75 + Math.cos(a) * 3.35];
    s.tube(Array.from({ length: 24 }, (_, i) => neck((i / 24) * Math.PI * 2, 0)), 0.62, RED, { seg: 9, closed: true });
    s.cloth(8, 6, (u, v) => { const a = Math.PI + (u - 0.5) * 2 * (1 - v), [x, y, z] = neck(a, -v * 4.9); return [x * 1.06, y, z * 1.06 - 0.5 - Math.sin(v * 2.4) * 1.05]; }, RED);
    if (s.mid) for (const [u, v] of [[-0.5, 0.2], [0, 0.18], [0.5, 0.2], [-0.22, 0.42], [0.24, 0.43], [0, 0.66]]) { const a = Math.PI + u * 1.3 * (1 - v), [x, y, z] = neck(a, -v * 4.9); s.ball(x * 1.06, y, z * 1.06 - 0.58 - Math.sin(v * 2.4) * 1.05, [0.34, 0.34, 0.12], YELLOW, { seg: 8 }); }
    s.ball(0, 6.35, -4.85, [0.85, 0.7, 0.6], darker(RED, 0.15), { seg: 10 });
    for (const k of [-1, 1]) s.ball(k * 1.35, 6.35, -4.8, [1.05, 0.62, 0.35], RED, { seg: 10 });
    // And a tail that hangs down on their side.
    s.tube([[0.8, 0.6, -3.9], [1.6, 1.9, -5.6], [2.3, 0.4, -6.3], [2.2, -3.2, -6.2], [1.7, -5.4, -6.35]], [0.55, 0.45, 0.36, 0.3, 0.3], HIDE, { seg: 9, smooth: 14 });
    s.ball(1.65, -6.5, -6.35, [0.75, 1.35, 0.7], DARK, { seg: 12 });
    s.at(0, 9.6, 1.9, () => bullHead(s), { rx: 0.2, rz: 0.06 });
  });
}

function bullHead(s: Sculpt) {
  s.ball(0, 0, 0, [4.3, 4.2, 3.7], HIDE, { seg: 28, pow: 2.4 });
  // A white blaze down its nose, and the muzzle.
  s.ball(0, -0.3, 1.25, [1.25, 3.5, 2.75], C.white, { seg: 18 });
  s.ball(0, -2.7, 2.6, [3.3, 2.2, 2.5], MUZZLE, { seg: 24, pow: 2.3 });
  // The mouth, a contented one.
  s.tube([[-2.7, -2.75, 3.95], [-1.9, -3.55, 4.55], [0, -3.8, 4.85], [1.9, -3.55, 4.55], [2.7, -2.75, 3.95]], 0.17, 0x7c4a3a, { seg: 6, smooth: 12 });
  // A gold ring through its nose.
  s.at(0, -2.75, 5.15, () => s.tube(Array.from({ length: 18 }, (_, i): V3 => { const a = (i / 18) * Math.PI * 2; return [Math.sin(a) * 1.15, Math.cos(a) * 1.15, 0]; }), 0.26, metal(0xf4bd3b, 0.8), { seg: 8, closed: true }), { rx: -0.25 });
  s.both((k) => {
    s.ball(1.35, -1.75, 4.75, [0.62, 0.5, 0.4], 0x7c4a3a, { seg: 12 });
    // Eyes that look down at whoever comes, a little to one side.
    s.ball(2.05, 1.05, 2.75, [1.28, 1.42, 1.1], { c: 0xfdfaf0, glow: Glow.lamp }, { seg: 20 });
    s.ball(2.05 + k * 0.32, 0.75, 3.55, [0.62, 0.74, 0.42], 0x1e1a1c, { seg: 14 });
    s.ball(2.05 + k * 0.32 - k * 0.2, 1.1, 3.92, 0.17, C.white, { seg: 8 });
    // Half-closed lids and brows that show it has seen it all before.
    s.ball(2.05, 1.35, 2.72, [1.4, 1.35, 1.2], DARK, { seg: 18, from: 0, to: 0.42 });
    s.tube([[0.75, 3.05, 3.1], [2, 3.45, 3.05], [3.35, 2.85, 2.3]], [0.3, 0.42, 0.28], DARK, { seg: 8, smooth: 6 });
    // Ears, under the horns.
    s.at(3.9, 1.6, -0.2, () => { s.ball(1.75, -0.2, 0, [2.05, 0.85, 0.65], HIDE, { seg: 16 }); s.ball(1.85, -0.22, 0.32, [1.55, 0.55, 0.45], 0xd99a86, { seg: 12 }); }, { rz: -0.28, ry: -0.2 });
    // Horns: out, forwards and up.
    s.tube([[2.6, 3, -0.4], [5.2, 3.7, -0.2], [7.9, 5, 0.3], [9.1, 7.6, 0.7], [8.4, 10.6, 0.9]], [1.15, 1.08, 0.88, 0.58, 0.1], HORN, { seg: 16, smooth: 20 });
    s.tube([[8.98, 8.7, 0.8], [8.85, 9.5, 0.86], [8.4, 10.75, 0.9]], [0.46, 0.34, 0.05], DARK, { seg: 12, smooth: 6 });
    if (s.mid) s.tube(Array.from({ length: 12 }, (_, i): V3 => { const a = (i / 12) * Math.PI * 2; return [3.35 + Math.sin(a) * 0.2, 3.2 + Math.cos(a) * 1.18, -0.4 + Math.sin(a) * 1.18]; }), 0.24, metal(0xf4bd3b, 0.7), { seg: 6, closed: true });
  });
  // A mop of curls between the horns.
  for (let i = 0; i < (s.mid ? 9 : 4); i++) s.blob(((i * 5) % 9 - 4) * 0.55, 3.4 + (i % 3) * 0.5, 1.5 + (i % 2) * 0.8 - Math.abs((i * 5) % 9 - 4) * 0.12, 1.05, i % 3 ? DARK : darker(HIDE, 0.12), { seed: i + 3, detail: 1 });
  // The daisy.
  s.tube([[1.7, -3.45, 4.5], [3, -3.7, 5.3], [4.6, -3.2, 5.6]], 0.15, C.leaf, { seg: 6, smooth: 6 });
  s.at(5, -3.05, 5.65, () => {
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; s.at(0, 0, 0, () => s.ball(0, 0.95, 0, [0.32, 0.62, 0.13], C.white, { seg: 8 }), { rz: a }); }
    s.ball(0, 0, 0.12, [0.52, 0.52, 0.3], YELLOW, { seg: 12 });
  }, { ry: 0.35, rx: -0.15 });
}
