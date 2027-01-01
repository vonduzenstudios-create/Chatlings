import { BAY, DEEP_END as D } from '../catalogue';
import { C, Glow, lit, metal, type Paint } from '../kit/paint';
import type { Sculpt, V2, V3 } from '../kit/sculpt';
import { EAVES, FOAM, FORECOURT, HINGE, LIFT, POOL, RAMP, STAIRS, TOWER } from '../../engine/skate/pool';
import { sheet } from '../../engine/sim/atlas';

const ON = sheet('deepend');

/**
 * The Deep End: a seaside pool from the days of striped bathing suits, drained and full of skateboards. The rim is a ring of 24
 * pieces with their backs to the sea. Then come the diving tower, the stairs, and the yard in front. Heights are those of the world.
 */

const CREAM = 0xf8ecd2, SHELL = 0xeedcb8, CORAL = 0xf0705a, TEAL = 0x26a09a, DEEP = 0x1f6f7d, SUN = 0xf9c22e, MINT = 0xbfe6d8, WHITE = 0xfdfaf2, PINK = 0xf6a5a0, NAVY = 0x24415f;
/** A round window: dark by day, and somebody is still up behind it at night. */
const PORT: Paint = lit(0x3b5a66, Glow.window);
const NEON = (c: number) => lit(c, Glow.always), STEEL = metal(C.steel, 0.7), BRASS = metal(C.brass, 0.7);
const ARC = (Math.PI * 2) / BAY.count, { rim, r: R, deck: DECK, wall: WALL } = POOL;

/** Turned round the middle of the pool. From the outside in it faces up, from the top down it faces inwards, and from the bottom up outwards. */
const ring = (s: Sculpt, profile: V2[], paint: Paint, o: { seg?: number; from?: number; to?: number } = {}) => {
  const from = o.from ?? -0.5, to = o.to ?? 0.5;
  s.lathe(0, 0, BAY.origin, profile, paint, { seg: o.seg ?? 4, arc: ARC * (to - from), from: Math.PI + from * ARC });
};
/** Work at a place on the ring, `along` in pieces from the middle of this one. In `fn`, -z is outwards and z = -r. */
const round = (s: Sculpt, along: number, fn: () => void) => s.at(0, 0, BAY.origin, fn, { ry: -along * ARC });

/** The white edge that everybody rolls over, the deck, and the wall that stands in the sea. */
function basin(s: Sculpt, top: number, far = WALL) {
  ring(s, [[R + 0.75, rim + 0.03], [R - 0.06, rim + 0.03], [R - 0.06, rim - 0.45]], WHITE);
  if (s.mid) for (let i = 0; i < 6; i += 2) ring(s, [[R + 0.76, rim + 0.045], [R - 0.075, rim + 0.045], [R - 0.075, rim - 0.44]], CORAL, { from: i / 6 - 0.5, to: (i + 1) / 6 - 0.5, seg: 1 });
  ring(s, [[R + 5, rim], [R + 0.75, rim]], SHELL);
  ring(s, [[R + 5.5, rim], [R + 5, rim]], TEAL);
  ring(s, [[far, rim], [R + 5.5, rim]], CREAM);
  if (far < WALL) return;
  // Outside, storey by storey like a cake.
  ring(s, [[WALL + 1.2, -4.4], [WALL + 1.2, 0.8], [WALL, 0.8], [WALL, top]], CREAM);
  for (const [y, h, c, out] of [[0.8, 0.5, TEAL, 0.5], [rim - 1.9, 0.35, CORAL, 0.25], [rim - 1.3, 0.35, TEAL, 0.25], [rim - 0.7, 0.35, CORAL, 0.25]] as const) ring(s, [[WALL + out, y], [WALL + out, y + h], [WALL, y + h]], c);
  if (!s.mid) return;
  for (const along of [-1 / 3, 0, 1 / 3]) round(s, along, () => {
    s.at(0, 4.6, -WALL, () => { s.cyl(0, 0, 0, 1.5, 1.35, 0.35, CORAL, { seg: 18 }); s.cyl(0, 0.05, 0, 1.12, 1.12, 0.34, PORT, { seg: 16 }); }, { rx: -Math.PI / 2 });
  });
  // Ribs that go all the way up.
  for (const along of [-0.5, -1 / 6, 1 / 6]) round(s, along, () => {
    s.box(0, 0.8, -WALL - 0.3, 0.9, top - 0.6, 0.8, WHITE, { bevel: 0.2 });
    s.ball(0, top + 0.4, -WALL - 0.3, 0.5, along === -0.5 ? SUN : WHITE, { seg: 8 });
  });
}
/** A white railing at the back of the deck. */
function railing(s: Sculpt, r = WALL - 0.3) {
  const at = (along: number, y: number): V3 => [Math.sin(along * ARC) * r, y, BAY.origin - Math.cos(along * ARC) * r], n = 8;
  for (const y of [0.55, 1.05]) s.tube(Array.from({ length: 5 }, (_, i) => at(i / 4 - 0.5, rim + y)), 0.055, WHITE, { seg: 5 });
  if (s.mid) for (let i = 0; i < n; i++) { const [x, , z] = at(i / n - 0.5, 0); s.cyl(x, rim, z, 0.05, 0.05, 1.1, WHITE, { seg: 5 }); }
}
function lamp(s: Sculpt, along: number, r: number, h = 5.4) {
  round(s, along, () => {
    s.cyl(0, rim, -r, 0.2, 0.1, h, TEAL, { seg: 8 });
    s.ball(0, rim + h + 0.35, -r, 0.55, lit(C.lampLight), { seg: 12 });
    s.lathe(0, rim + h - 0.15, -r, [[0.1, 0], [0.45, 0.05], [0.36, 0.22]], TEAL, { seg: 10 });
  });
}

/** With seats for the crowd, under a striped roof. */
export function stand(s: Sculpt) {
  const { stands: { r, y, rows, rise, deep } } = D, back = y + rows * rise + 2.2;
  basin(s, back);
  for (let i = rows - 1; i >= 0; i--) {
    const front = r + i * deep, top = y + i * rise;
    ring(s, [[front + deep, top], [front, top]], i % 2 ? MINT : CREAM);
    ring(s, [[front, top], [front, i ? top - rise : rim]], i % 2 ? TEAL : DEEP);
  }
  ring(s, [[WALL + 0.2, back], [WALL - 0.15, back], [WALL - 0.15, y + (rows - 1) * rise]], CREAM);
  // The roof: stripes of cloth from the back wall towards the pool.
  const from = WALL + 1.4, to = r - 0.4, high = back + 3.4, n = 8;
  for (const along of [-0.48, 0.48]) round(s, along, () => {
    s.tube([[0, back - 0.4, -WALL], [0, high, -from + 0.4], [0, high - 0.5, -to - 0.2]], 0.13, WHITE, { seg: 6 });
  });
  for (let i = 0; i < n; i++) s.cloth(1, 4, (u, v) => {
    const a = ((i + u) / n - 0.5) * ARC, d = from + (to - from) * v;
    return [Math.sin(a) * d, high - v * 0.5 + Math.sin(v * Math.PI) * 0.5, BAY.origin - Math.cos(a) * d];
  }, i % 2 ? CORAL : WHITE, { back: i % 2 ? 0xc9584a : 0xe2dccb });
  // The edge hangs down in tongues.
  if (s.mid) for (let i = 0; i < n; i++) round(s, (i + 0.5) / n - 0.5, () => {
    const w = (to * ARC) / n;
    s.slab(0, high - 0.5, -to, [[-w / 2, 0], [-w / 2, -0.5], [-w / 4, -0.85], [0, -0.95], [w / 4, -0.85], [w / 2, -0.5], [w / 2, 0]], 0.06, i % 2 ? CORAL : WHITE, { bevel: 0 });
  });
}

/** Only a railing, a lamp and the sea behind it. */
export function open(s: Sculpt) {
  basin(s, rim + 0.2);
  railing(s);
  lamp(s, 0, WALL - 1.6);
  if (s.mid) for (const along of [-0.28, 0.28]) round(s, along, () => {
    // Somebody's deckchair.
    s.at(0, rim, -WALL + 2.6, () => {
      for (const x of [-0.45, 0.45]) { s.tube([[x, 0, 0.7], [x, 1.25, -0.6]], 0.045, C.woodLight, { seg: 5 }); s.tube([[x, 0, -0.7], [x, 0.75, 0.35]], 0.045, C.woodLight, { seg: 5 }); }
      s.cloth(1, 5, (u, v) => [(u - 0.5) * 0.8, 1.2 - v * 0.8 - Math.sin(v * Math.PI) * 0.22, -0.55 + v * 1.15], along < 0 ? CORAL : TEAL);
    }, { ry: along * 0.6 });
  });
}

/** Striped huts, where people used to change into their bathing suits. */
export function huts(s: Sculpt) {
  basin(s, rim + 0.2);
  railing(s);
  const w = 2.9;
  [[CORAL, WHITE], [SUN, WHITE], [TEAL, WHITE], [PINK, NAVY]].forEach(([a, b], i) => round(s, (i - 1.5) * 0.235, () => s.at(0, rim, -WALL + 2.7, () => {
    for (let k = 0; k < 6; k++) s.box(-w / 2 + ((k + 0.5) * w) / 6, 0, 0, w / 6, 2.9, 3, k % 2 ? a : b, { bevel: 0.02 });
    s.slab(0, 2.9, 0, [[-w / 2 - 0.25, -0.1], [w / 2 + 0.25, -0.1], [0, 1.45]], 3.3, a, { bevel: 0.06 });
    s.box(0, 0, 1.5, 1.15, 2.1, 0.12, b === NAVY ? CREAM : DEEP, { bevel: 0.04 });
    s.ball(0.36, 1.05, 1.6, 0.07, BRASS, { seg: 6 });
    s.ball(0, 3.25, 1.62, 0.24, PORT, { seg: 10 });
  })));
}

/** Where the stairs come up: nothing behind the deck, and a pylon with a lamp on either side. */
export function landing(s: Sculpt) {
  basin(s, rim, DECK + 0.6);
}

/** Behind the tower and the tap: more room, and nothing on it. */
export function bare(s: Sculpt) {
  basin(s, rim + 0.2);
  railing(s);
}

// --- The tower ---------------------------------------------------------------

/** Stands on the origin, which is on the edge of its ramp. The pool is in the east, at +x. */
export function tower(s: Sculpt) {
  const { half, top, edge } = TOWER, back = -(TOWER.x - edge) * 2 - 0.4, middle = back / 2;
  // Two slim towers with a gap between them, on a foot that stands in the sea.
  s.box(middle, -4.4, 0, 17, 5.4, 15, CREAM, { bevel: 0.4 });
  s.box(middle, 1, 0, 15.4, 0.6, 13.4, TEAL, { bevel: 0.1 });
  for (const k of [-1, 1]) s.at(middle - 0.4, 0, k * (half + 0.1), () => {
    s.box(0, 1.2, 0, 7.6, top - 1.9, 2.7, CREAM, { bevel: 0.35, taper: [0.86, 0.9] });
    for (const x of [-2.6, 0, 2.6]) s.box(x * 0.94, 1.2, k * 0.12, 0.55, top - 1.9, 2.8, WHITE, { bevel: 0.16, taper: [1, 0.92] });
    if (s.mid) for (let y = 13.5; y < top - 4; y += 4.4) for (const x of [-1.3, 1.3]) s.at(x, y, k * 1.24, () => { s.cyl(0, 0, 0, 0.72, 0.62, 0.3, CORAL, { seg: 12 }); s.cyl(0, 0.06, 0, 0.5, 0.5, 0.27, PORT, { seg: 12 }); }, { rx: (k * Math.PI) / 2 });
    for (const [y, c] of [[11, CORAL], [22, TEAL], [top - 3.2, CORAL]] as const) s.box(0, y, 0, 8.1, 0.55, 3.1, c, { bevel: 0.12 });
  });
  // A stripe of neon down each edge towards the pool.
  for (const k of [-1, 1]) s.tube([[middle + 3.75, 12, k * (half + 0.1)], [middle + 3.2, top - 1.4, k * (half + 0.1)]], 0.16, NEON(0xff6f91), { seg: 8 });
  // The platform, with its railing.
  s.box((back - 0) / 2, top - 0.75, 0, -back + 0.2, 0.75, EAVES * 2, WHITE, { bevel: 0.12 });
  s.box((back - 0) / 2, top - 1.15, 0, -back - 0.6, 0.45, half * 2 + 2.6, CORAL, { bevel: 0.1 });
  for (const k of [-1, 1]) {
    // In the north it is open where people step out of the lift.
    const lift = edge - TOWER.x, open = LIFT.half + 0.1;
    for (const [from, to] of k > 0 ? [[-0.3, back + 0.2]] : [[-0.3, lift + open], [lift - open, back + 0.2]]) {
      for (const y of [0.55, 1.1]) s.tube([[from, top + y, k * 4.7], [to, top + y, k * 4.7]], 0.06, STEEL, { seg: 5 });
      if (k < 0) for (const x of [from, to]) s.cyl(x, top, k * 4.7, 0.05, 0.05, 1.12, STEEL, { seg: 5 });
    }
    if (k > 0) for (let i = 0; i <= 5; i++) s.cyl(-0.3 + (i * (back + 0.5)) / 5, top, k * 4.7, 0.05, 0.05, 1.12, STEEL, { seg: 5 });
  }
  // A roof on four posts. The largest of all the ducks looks down on everybody from there, and she isn't impressed.
  for (const x of [-3.4, back + 0.7]) for (const k of [-1, 1]) s.cyl(x, top, k * 4.3, 0.22, 0.18, 5, WHITE, { seg: 8 });
  s.lathe(-6.4, top + 4.9, 0, [[0, 0], [5.6, 0], [6, 0.35], [5.6, 0.8], [4.4, 1.15], [0, 1.3]], TEAL, { seg: 28 });
  s.lathe(-6.4, top + 5.2, 0, [[6.02, 0], [6.1, 0.12], [6.02, 0.24]], NEON(0x7ff5e4), { seg: 28 });
  s.at(-6.8, top + 6.1, 0, () => duck(s, 3.1, true), { ry: Math.PI / 2 });
  // Divers made of light, all the way down the side that faces the town.
  const north = -half - 1.62;
  if (s.lod < 2) [[-1.6, 30.4, 0.2], [0, 25.4, 1.3], [0.9, 19.4, 2.3], [0.7, 13.6, 2.95]].forEach(([x, y, turn], i) => s.at(middle + x, y, north, () => diver(s, [0xff6f91, 0xffc83d, 0x7ff5e4, 0xff6f91][i]), { rz: turn }));
}

/** Somebody in one long leap, made of tubes of light. */
function diver(s: Sculpt, c: number) {
  const p = NEON(c);
  s.tube([[-0.1, -1.7, 0], [0.12, -0.7, 0], [0, 0.3, 0], [-0.05, 0.75, 0]], 0.13, p, { seg: 7, smooth: 10 });
  s.tube([[0, 0.55, 0], [0.5, 1.2, 0], [0.62, 2, 0]], 0.1, p, { seg: 7, smooth: 8 });
  s.ball(0.05, 1.2, 0, [0.32, 0.36, 0.12], p, { seg: 12 });
}

/** A rubber duck of any size, sitting on the ground and looking along +z. `cool` has sunglasses. */
export function duck(s: Sculpt, size: number, cool = false) {
  const yellow: Paint = { c: 0xffd21f, shine: 0.45 }, bill: Paint = { c: 0xff7a2f, shine: 0.4 };
  s.at(0, 0, 0, () => {
    s.ball(0, 0.72, 0, [0.92, 0.74, 1.12], yellow, { seg: 24 });
    s.tube([[0, 0.9, -0.75], [0, 1.15, -1.15], [0, 1.5, -1.35]], [0.5, 0.32, 0.06], yellow, { seg: 12, smooth: 10 });
    for (const k of [-1, 1]) s.at(k * 0.84, 0.82, -0.1, () => s.ball(0, 0, 0, [0.2, 0.4, 0.66], { c: 0xffc400, shine: 0.45 }, { seg: 14 }), { rz: k * -0.25, rx: 0.25 });
    s.ball(0, 1.78, 0.42, 0.66, yellow, { seg: 22 });
    s.ball(0, 1.68, 1.06, [0.34, 0.1, 0.32], bill, { seg: 14 });
    s.ball(0, 1.56, 1.0, [0.27, 0.08, 0.26], { c: 0xe8601c, shine: 0.3 }, { seg: 12 });
    if (cool) {
      for (const k of [-1, 1]) s.at(k * 0.27, 1.94, 0.98, () => s.box(0, -0.16, 0, 0.44, 0.32, 0.14, { c: 0x1c1f2b, shine: 1 }, { bevel: 0.09 }), { ry: k * 0.32 });
      s.box(0, 1.98, 1.05, 0.2, 0.07, 0.08, 0x1c1f2b, { bevel: 0.02 });
      for (const k of [-1, 1]) s.tube([[k * 0.47, 2.0, 0.92], [k * 0.67, 1.98, 0.4]], 0.04, 0x1c1f2b, { seg: 5 });
    } else for (const k of [-1, 1]) {
      s.ball(k * 0.27, 1.94, 0.96, [0.14, 0.17, 0.09], WHITE, { seg: 12 });
      s.ball(k * 0.26, 1.94, 1.03, [0.075, 0.1, 0.05], 0x1c1f2b, { seg: 10 });
    }
  }, { s: size });
}

/** One plank after another along part of the ramp. `from` and `to` are numbers of its points, and `u0`, `y0` is where the origin is: metres west of the middle, and height. +x is east. */
export function slope(s: Sculpt, from: number, to: number, u0: number, y0: number) {
  const wide = 2.3, line = RAMP.slice(from, to + 1).map(({ x, y }): V2 => [u0 - x, y - y0]);
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1], [bx, by] = line[i];
    s.sheet([ax, ay, -wide], [ax, ay, wide], [bx, by, wide], [bx, by, -wide], i % 2 ? MINT : WHITE);
    s.sheet([ax, ay - 0.35, -wide], [ax, ay - 0.35, wide], [bx, by - 0.35, wide], [bx, by - 0.35, -wide], DEEP);
    // Two stripes to aim along.
    for (const z of [-0.95, 0.95]) s.sheet([ax, ay + 0.02, z - 0.13], [ax, ay + 0.02, z + 0.13], [bx, by + 0.02, z + 0.13], [bx, by + 0.02, z - 0.13], CORAL);
  }
  for (const k of [-1, 1]) {
    s.tube(line.map(([x, y]): V3 => [x, y - 0.12, k * wide]), 0.24, CORAL, { seg: 8 });
    s.tube(line.map(([x, y]): V3 => [x, y + 0.18, k * wide]), 0.07, NEON(0xffe07a), { seg: 6 });
  }
}

/** The part of the ramp that is always there, with what holds it up. The origin is on the edge at the top, at the height of the sea. */
export function ramp(s: Sculpt) {
  slope(s, 0, HINGE, TOWER.edge, 0);
  const at = (i: number): V2 => [TOWER.edge - RAMP[i].x, RAMP[i].y];
  // Rods from the tower, thinner and thinner.
  for (const k of [-1, 1]) {
    for (const [i, y] of [[11, 24.5], [14, 17], [17, 11.5]] as const) { const [x, h] = at(i); s.tube([[-1.7, y, k * 3.4], [x, h - 0.4, k * 2.2]], 0.16, WHITE, { seg: 6 }); }
    const [x, y] = at(HINGE);
    s.tube([[x, y, k * 2.6], [x, y, k * 3.3]], 0.55, SUN, { seg: 12, caps: 'flat' });
    s.tube([[-1.7, 33, k * 3.6], [x, y, k * 3]], 0.07, STEEL, { seg: 5 });
  }
}
/** Everything past the hinge. It turns round the origin. */
export const leaf = (s: Sculpt) => slope(s, HINGE, RAMP.length - 1, RAMP[HINGE].x, RAMP[HINGE].y);

// --- In front ----------------------------------------------------------------

/** Up from the yard to the deck. The origin is in the middle of the foot of it. */
export function stairs(s: Sculpt) {
  const { half, foot, top } = STAIRS, long = top - foot, high = rim - FORECOURT.y, n = s.mid ? 24 : 8;
  for (let i = 0; i < n; i++) s.box(0, -4, ((i + 0.5) * long) / n, half * 2, 4 + FORECOURT.y + (high * (i + 1)) / n - high / n / 2, long / n + 0.01, i % 2 ? CREAM : SHELL, { bevel: 0 });
  for (const k of [-1, 1]) {
    // Ledges at the sides, waxed by a thousand boards.
    s.at(k * (half + 0.9), 0, 0, () => {
      s.slab(0, 0, 0, [[0, -4], [long + 1, -4], [long + 1, rim + 0.75], [long - 0.4, rim + 0.75], [-0.9, FORECOURT.y + 0.75], [-0.9, -4]], 1.8, CORAL, { bevel: 0.12 });
      s.slab(0, 0, 0, [[long + 1, rim + 0.76], [long + 1, rim + 0.95], [long - 0.4, rim + 0.95], [-1.1, FORECOURT.y + 0.95], [-1.1, FORECOURT.y + 0.76]], 2.1, WHITE, { bevel: 0.05 });
    }, { ry: -Math.PI / 2 });
  }
  // A rail in the middle.
  s.tube([[0, FORECOURT.y + 0.95, -0.6], [0, rim + 0.95, long - 0.4]], 0.07, BRASS, { seg: 6 });
  for (let i = 0; i <= 6; i++) { const k = i / 6; s.cyl(0, FORECOURT.y + high * k - 0.4, k * long - 0.3 + 0.2, 0.05, 0.05, 1.3, BRASS, { seg: 5 }); }
}

/** Over the foot of the stairs, with the name on it. Its letters are in view/games/skate.ts. The origin is between its feet. */
export function gateway(s: Sculpt) {
  const w = STAIRS.half + 2.6;
  for (const k of [-1, 1]) {
    for (const [r, h, c] of [[1.5, 3.4, TEAL], [1.18, 7.2, CREAM], [0.86, 11, WHITE]] as const) s.cyl(k * w, 0, 0, r, r * 0.96, h, c, { seg: 14 });
    for (const y of [3.4, 7.2]) s.cyl(k * w, y, 0, 1.3, 1.3, 0.28, CORAL, { seg: 14 });
    s.ball(k * w, 11.9, 0, 1.05, lit(C.lampLight), { seg: 14 });
  }
  s.box(0, 7.9, 0, w * 2, 0.7, 1.1, CORAL, { bevel: 0.15 });
  s.box(0, 8.6, 0, w * 2 - 2.6, 2.9, 0.55, NAVY, { bevel: 0.2 });
  for (const y of [8.62, 11.4]) s.tube([[-w + 1.4, y, 0], [w - 1.4, y, 0]], 0.15, NEON(0xffc83d), { seg: 6 });
  // A board with one end gone.
  s.at(0, 12.9, 0, () => {
    s.tube([[-3.2, 0.5, 0], [-2.5, 0.02, 0], [2.5, 0.02, 0], [3.2, 0.5, 0]], 0.62, SUN, { seg: 12, flat: 0.24, smooth: 14, caps: 'round' });
    for (const x of [-1.9, 1.9]) for (const z of [-0.45, 0.45]) s.at(x, -0.42, z, () => s.cyl(0, -0.15, 0, 0.34, 0.34, 0.3, WHITE, { seg: 12 }), { rx: Math.PI / 2 });
  }, { rz: 0.07 });
}

/** The yard, with things to skate on. The origin is on the ground in the middle of its northern edge. */
export function yard(s: Sculpt) {
  const { x0, x1, y, z0 } = FORECOURT, mid = (x0 + x1) / 2, w = x1 - x0, deep = 13;
  // Straight in front, and out to both sides as far as the pool lets it.
  s.box(0, -4, deep / 2, w, 4 + y, deep, 0xd9cfba, { bevel: 0.12 });
  s.box(0, -4, deep / 2 + 0.2, w + 0.9, 4 + y - 0.45, deep + 0.5, TEAL, { bevel: 0.1 });
  for (let i = -6; i <= 6; i++) s.box(i * 8.3, y - 0.01, deep / 2, 0.14, 0.02, deep - 0.6, 0xc2b69d, { bevel: 0 });
  for (const z of [4.4, 8.8]) s.box(0, y - 0.01, z, w - 0.8, 0.02, 0.14, 0xc2b69d, { bevel: 0 });
  const X = (x: number) => ON.x(x) - mid, Z = (z: number) => ON.z(z) - z0;
  const quarter = (x: number, z: number, yaw: number, wide: number, c: number) => s.at(X(x), y, Z(z), () => {
    const curve: V2[] = Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * 1.25; return [2.6 * (Math.sin(1.25) - Math.sin(a)) , 2.6 * (1 - Math.cos(a))] as const; });
    s.slab(0, 0, 0, [...curve, [-1.4, 1.78], [-1.4, 0]], wide, c, { bevel: 0.02 });
    s.tube([[0, 1.8, -wide / 2], [0, 1.8, wide / 2]], 0.08, STEEL, { seg: 6 });
  }, { ry: yaw });
  quarter(-361.5, 52.5, 0, 9, CORAL);
  quarter(-329.5, 53.2, Math.PI, 7.4, TEAL);
  // A box with a slope on either side, a ledge, and a rail to slide along.
  s.at(X(-346), y, Z(53), () => {
    s.slab(0, 0, 0, [[-3.8, 0], [3.8, 0], [1.5, 1.1], [-1.5, 1.1]], 4.4, SUN, { bevel: 0.05 });
    s.box(0, 1.1, 1.4, 3, 0.4, 0.8, WHITE, { bevel: 0.05 });
  });
  s.tube([[X(-354), y, Z(48.4)], [X(-354), y + 0.6, Z(48.4)], [X(-341), y + 0.6, Z(48.4)], [X(-341), y, Z(48.4)]], 0.07, STEEL, { seg: 7 });
  // Somebody's old bathtub. Why not.
  s.at(X(-336), y, Z(49.4), () => {
    s.ball(0, 0.75, 0, [1.5, 0.75, 0.85], WHITE, { seg: 18, pow: 2.6 });
    s.ball(0, 1.16, 0, [1.32, 0.4, 0.68], 0xb9c8c6, { seg: 16, pow: 2.6 });
    s.tube([[1.5, 1, 0], [1.55, 1.8, 0], [1.15, 1.95, 0], [1.05, 1.7, 0]], 0.06, BRASS, { seg: 6, smooth: 10 });
    for (const x of [-1, 1]) for (const z of [-0.5, 0.5]) s.ball(x, 0.12, z, 0.16, BRASS, { seg: 7 });
  }, { ry: 0.3 });
  foamPool(s, FOAM.x - mid, FOAM.z - z0);
}

/** Where the plughole spits people out. */
function foamPool(s: Sculpt, x: number, z: number) {
  const { r, y } = FOAM;
  s.lathe(x, 0, z, [[r + 1.5, -4], [r + 1.5, y - 0.1], [r + 1.2, y + 0.25], [r + 0.3, y + 0.25], [r, y - 0.1], [r, 0]], CREAM, { seg: 40 });
  s.lathe(x, 0, z, [[r + 1.54, y - 0.75], [r + 1.54, y - 0.35]], CORAL, { seg: 40 });
  s.lathe(x, 0, z, [[r + 0.05, 0], [0, 0]], 0x8fd8de, { seg: 40 });
}

/** A judge's chair, three metres and a half up a ladder. The origin is on the deck, and the seat is `DEEP_END.chair` up. */
export function chair(s: Sculpt) {
  const h = D.chair;
  for (const x of [-1, 1]) for (const z of [-1, 1]) s.tube([[x * 1.15, 0, z * 1.05], [x * 0.75, h, z * 0.7]], 0.11, WHITE, { seg: 6 });
  for (let i = 1; i < 6; i++) { const k = i / 6; s.box(0, h * k, -(1.05 - 0.35 * k), 2.1 - 0.7 * k, 0.09, 0.09, C.woodLight, { bevel: 0.02 }); }
  s.box(0, h, 0, 2.1, 0.16, 1.9, CORAL, { bevel: 0.05 });
  for (const x of [-1, 1]) s.box(x * 1, h + 0.16, -0.1, 0.12, 0.6, 1.6, WHITE, { bevel: 0.04 });
  // A parasol, because rubber doesn't like the sun.
  s.cyl(0, h, -0.95, 0.06, 0.05, 4.2, WHITE, { seg: 6 });
  for (let i = 0; i < 8; i++) s.lathe(0, h + 3.5, -0.5, [[2.1, 0], [1.2, 0.5], [0, 0.85]], i % 2 ? WHITE : TEAL, { seg: 2, arc: Math.PI / 4, from: (i * Math.PI) / 4 });
}
