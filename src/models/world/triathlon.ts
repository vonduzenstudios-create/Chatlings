import { DECK, FOOT_Z, KICKER, PENNY, RAMP, STAND, SWIMS_AT, WAY_IN, BIKE_GATE, APRON } from '../../engine/games/triathlon/course';
import { C, darker, Glow, lighter, lit, metal, primary, type Paint } from '../kit/paint';
import { Motion, type Sculpt, type V2, type V3 } from '../kit/sculpt';

/**
 * The triathlon: the deck at Whale Bay, the clockwork whale that people swim round, the racks and the bikes, and in the bike yard
 * the ramp and the penny-farthing that is as tall as a church.
 */

const TEAL = 0x2f8f93, NAVY = 0x2b4a6f, CORAL = 0xe8604c, SUN = 0xf7cf4d, BRASS = metal(0xe2ab45, 0.75), RUBBER = 0x2b2f36;
const PLANKS = [0xd8b483, 0xcfa873, 0xdfbf92];
const ring = (r: number, n: number, at: (sin: number, cos: number) => V3): V3[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return at(Math.sin(a) * r, Math.cos(a) * r); });

/** In metres from the middle of the deck. The top is at 0. */
export function bayDeck(s: Sculpt) {
  const wide = DECK.x1 - DECK.x0, deep = DECK.z1 - DECK.z0, X = (DECK.x0 + DECK.x1) / 2, Z = (DECK.z0 + DECK.z1) / 2, rows = s.fine ? 30 : s.mid ? 15 : 5;
  for (let i = 0; i < rows; i++) s.box(0, -0.16, -deep / 2 + ((i + 0.5) / rows) * deep, wide, 0.16, deep / rows - (s.mid ? 0.04 : 0), PLANKS[(i * 7) % 3], { bevel: 0 });
  s.box(0, -0.3, 0, wide - 0.1, 0.16, deep - 0.1, C.woodDark, { bevel: 0 });
  // Stripes round the edge, and a bright line along the part that people dive from.
  const edge = s.mid ? 32 : 10;
  for (let i = 0; i < edge; i++) for (const k of [-1, 1]) s.box(-wide / 2 + ((i + 0.5) / edge) * wide, -0.62, k * (deep / 2 + 0.03), wide / edge, 0.6, 0.14, i % 2 ? C.white : TEAL, { bevel: 0 });
  for (const k of [-1, 1]) s.box(k * (wide / 2 + 0.03), -0.62, 0, 0.14, 0.6, deep, TEAL, { bevel: 0 });
  s.box(APRON.x - X, 0, deep / 2 - 0.22, APRON.half * 2 + 0.6, 0.03, 0.36, CORAL, { bevel: 0 });
  for (const k of [-1, 1]) s.box(APRON.x - X + k * (APRON.half + 0.55), 0, deep / 2 - 7, 0.22, 0.03, 14, SUN, { bevel: 0 });
  if (s.mid) for (let i = 0; i < 12; i++) for (const k of [-1, 1]) s.cyl(-wide / 2 + 1 + (i / 11) * (wide - 2), -5, k * (deep / 2 - 0.4), 0.24, 0.24, 4.8, C.woodDark, { seg: 7, bevel: 0 });
  // Down to the beach: one way for the bikes, and one for people.
  for (const [g, c] of [[BIKE_GATE, CORAL], [WAY_IN, TEAL]] as const) {
    const long = DECK.z0 - FOOT_Z, x = g.x - X, z = DECK.z0 - Z;
    s.sheet([x - g.half, -0.01, z], [x + g.half, -0.01, z], [x + g.half, -0.75, z - long], [x - g.half, -0.75, z - long], PLANKS[0]);
    for (const k of [-1, 1]) s.tube([[x + k * g.half, 0.02, z], [x + k * g.half, -0.72, z - long]], 0.09, c, { seg: 6 });
  }
  // Bollards with a rope along the sides that nobody jumps off.
  const post = (x: number, z: number) => { s.cyl(x, 0, z, 0.13, 0.1, 0.95, C.white, { seg: 8, bevel: 0.03 }); s.ball(x, 1, z, 0.15, CORAL, { seg: 8 }); };
  if (!s.mid) return;
  for (const k of [-1, 1]) {
    const x = k * (wide / 2 - 0.25);
    for (let i = 0; i <= 6; i++) post(x, -deep / 2 + 0.3 + (i / 6) * (deep - 0.6));
    for (let i = 0; i < 6; i++) { const a = -deep / 2 + 0.3 + (i / 6) * (deep - 0.6), b = a + (deep - 0.6) / 6; s.tube([[x, 0.86, a], [x, 0.6, (a + b) / 2], [x, 0.86, b]], 0.045, 0xf3ead6, { seg: 5, smooth: 6 }); }
  }
}

/** Out of the water. Its top end is at 0, and it goes down along z. */
export function bayRamp(s: Sculpt) {
  const long = RAMP.z - DECK.z1, down = SWIMS_AT - DECK.y, n = s.mid ? 9 : 4;
  s.sheet([RAMP.half, -0.02, 0], [-RAMP.half, -0.02, 0], [-RAMP.half, down, long], [RAMP.half, down, long], 0x3f9aa0);
  for (let i = 0; i < n; i++) { const k = (i + 0.5) / n; s.box(0, down * k - 0.02, long * k, RAMP.half * 2, 0.07, 0.12, C.white, { bevel: 0 }); }
  s.both(() => {
    s.tube([[RAMP.half, 0.05, -0.2], [RAMP.half, down + 0.1, long]], 0.16, CORAL, { seg: 8 });
    // A pole with a flag at the foot, so that swimmers can see it from afar.
    s.cyl(RAMP.half + 0.4, down, long, 0.12, 0.09, 7.6, C.white, { seg: 8 });
    s.moving(Motion.flag, [RAMP.half + 0.4, 5.2, long], () => s.cloth(6, 3, (u, v) => [RAMP.half + 0.45 + u * 2.4, 5.7 - v * 1.3 * (1 - u * 0.3) - u * 0.2, long], SUN));
  });
}

/** Rows of seats on a raft, under a striped awning. The first row is at the origin, and everybody looks along +z. */
export function bayStand(s: Sculpt) {
  const { wide, rows, deep, rise, y } = STAND, back = rows * deep, top = y + rows * rise + 3;
  s.box(0, -0.75, -back / 2 + 0.5, wide + 3, 0.95, back + 2.4, C.woodLight, { bevel: 0.08 });
  for (const k of s.mid ? [-2, -1, 0, 1, 2] : [-1, 1]) s.at(0, 0, 0, () => s.cyl(k * wide * (s.mid ? 0.235 : 0.4), -0.6, -back / 2 + 0.5, 0.5, 0.5, 0.1, TEAL, { seg: 10 }));
  for (let i = 0; i < rows; i++) {
    s.box(0, 0.1, -i * deep, wide, y - 0.1 + i * rise, deep, i % 2 ? 0xe9d5ae : 0xf1e0bd, { bevel: 0 });
    if (s.mid) s.box(0, y + i * rise, -i * deep - deep * 0.3, wide, 0.3, deep * 0.3, i % 2 ? TEAL : CORAL, { bevel: 0 });
  }
  const n = s.mid ? 12 : 6;
  for (let i = 0; i < n; i++) { const a = -wide / 2 + (i / n) * wide, b = a + wide / n; s.sheet([a, top + 0.8, -back - 0.4], [b, top + 0.8, -back - 0.4], [b, top - 0.3, 0.4], [a, top - 0.3, 0.4], i % 2 ? C.white : CORAL); }
  for (const x of [-0.5, -0.17, 0.17, 0.5]) { s.cyl(x * (wide - 0.3), 0.1, 0.35, 0.09, 0.08, top - 0.4, C.white, { seg: 7 }); s.cyl(x * (wide - 0.3), 0.1, -back - 0.3, 0.09, 0.08, top + 0.65, C.white, { seg: 7 }); }
}

const HIDE = 0x3f7fae, DEEP = 0x2d5f8c, BELLY = 0xf1ead8;

/** The whale without its tail. It looks along +z, and the water is at -0.5. */
export function whale(s: Sculpt) {
  // The body in slices from the nose to where the tail begins: [z, half its width, its top].
  const slices: [number, number, number][] = [[19.6, 1.2, 1.2], [18.4, 3.9, 3.5], [15.5, 5.9, 5.5], [10.5, 6.8, 6.9], [4, 6.7, 7], [-3, 5.8, 6], [-9.5, 4.4, 4.3], [-15, 2.9, 2.6], [-19.4, 1.9, 1.3]];
  const at = (u: number): [number, number, number] => {
    const k = u * (slices.length - 1), i = Math.min(slices.length - 2, Math.floor(k)), t = k - i, [a, b, c, d] = [Math.max(0, i - 1), i, i + 1, Math.min(slices.length - 1, i + 2)].map((j) => slices[j]);
    return [0, 1, 2].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)) as [number, number, number];
  };
  const skin = (from: number, to: number, paint: Paint, out = 0, u0 = 0, u1 = 1) => s.cloth(s.fine ? 34 : s.mid ? 20 : 10, s.fine ? 16 : s.mid ? 10 : 6, (u, v) => {
    const [z, w, h] = at(u0 + u * (u1 - u0)), a = from + v * (to - from), up = h + 2.4;
    return [Math.sin(a) * (w + out), -2.4 + Math.cos(a) * (up + out), z + (u0 === 0 && u === 0 ? out : 0)];
  }, paint, { back: paint, centre: [0, -2.4, 0] });
  skin(-1.32, 1.32, HIDE);
  for (const k of [-1, 1]) skin(k * 1.3, k * 1.75, BELLY);
  // Painted wooden scales: rows of darker plates over the back, like a toy that somebody has mended often.
  for (const [a, b] of [[0.3, 0.335], [0.5, 0.535], [0.7, 0.735]] as const) skin(-1.2, 1.2, BRASS, 0.09, a, b);
  skin(-0.16, 0.16, DEEP, 0.07, 0.16, 0.98);
  // The big smile, and the grooves under its chin.
  const lip = (a: number, u: number, out: number): V3 => { const [z, w, h] = at(u); return [Math.sin(a) * (w + out), -2.4 + Math.cos(a) * (h + 2.4 + out), z]; };
  s.both((k) => {
    s.tube([[0, 0.55, 19.95], lip(1.0, 0.06, 0.12), lip(1.12, 0.15, 0.1), lip(1.13, 0.25, 0.1), lip(1.0, 0.33, 0.12), lip(0.9, 0.355, 0.14)], [0.2, 0.22, 0.22, 0.22, 0.2, 0.1], DEEP, { seg: 7, smooth: 14 });
    // Eyes as big as a door, looking at whoever swims by.
    const [ex, ey, ez] = lip(0.88, 0.27, 0);
    s.ball(ex - 0.1, ey + 0.3, ez, [0.8, 1.35, 1.25], { c: 0xfdfaf0, glow: Glow.lamp }, { seg: 18 });
    s.ball(ex + 0.42, ey + 0.2 , ez + 0.35, [0.42, 0.78, 0.7], 0x1e1a1c, { seg: 14 });
    s.ball(ex + 0.78, ey + 0.55, ez + 0.6 * k, 0.17, C.white, { seg: 8 });
    s.ball(ex - 0.12, ey + 0.6, ez, [0.92, 1.3, 1.42], DEEP, { seg: 16, from: 0, to: 0.4 });
    // Fins that lie on the water.
    s.tube([lip(1.35, 0.42, -0.5), [9.2, -0.35, 1.6], [11.6, -0.3, -2.6]], [1.7, 1.5, 0.35], DEEP, { seg: 12, flat: 0.26, smooth: 10 });
    // Portholes, because somebody has to steer it.
    if (s.mid) for (const u of [0.42, 0.57, 0.65]) { const [px, py, pz] = lip(1.02, u, 0.02); s.at(px, py, pz, () => { s.cyl(0, 0, 0, 0.62, 0.62, 0.16, BRASS, { seg: 14 }); s.cyl(0, 0.08, 0, 0.44, 0.44, 0.13, lit(0xffdf8a), { seg: 12 }); }, { rz: -1.08 }); }
    if (s.fine) for (let i = 0; i < 26; i++) { const [px, py, pz] = lip(0.25 + (i % 13) * 0.075, i < 13 ? 0.317 : 0.717, 0.14); s.ball(px, py, pz, 0.13, darker(0xe2ab45, 0.3), { seg: 5 }); }
  });
  // Barnacles on its nose.
  if (s.mid) for (const [a, u, r] of [[0.3, 0.13, 0.42], [0.48, 0.15, 0.3], [0.2, 0.17, 0.26], [-0.55, 0.12, 0.34], [-0.4, 0.4, 0.4], [-0.52, 0.42, 0.26], [0.62, 0.46, 0.36]] as const) { const [px, py, pz] = lip(a, u, 0); s.at(px, py, pz, () => { s.cyl(0, -0.1, 0, r, r * 0.55, r * 1.1, 0xe9dcc0, { seg: 8 }); s.ball(0, r * 0.95, 0, r * 0.4, 0x8f7f6a, { seg: 6 }); }, { rz: -a }); }
  // The pipe that the water comes out of, and the key that somebody has to wind it up with.
  const [, bh, bz] = lip(0, 0.36, 0), [, kh, kz] = lip(0, 0.62, 0);
  s.lathe(0, bh - 0.4, bz, [[1.15, 0], [1.05, 0.7], [0.72, 1.05], [0.95, 1.5], [0.75, 1.5], [0.5, 1.1]], BRASS, { seg: 16 });
  s.cyl(0, kh - 0.5, kz, 0.95, 0.8, 0.9, BRASS, { seg: 14 });
  s.moving(Motion.spinY, [0, kh, kz], () => {
    s.cyl(0, kh + 0.2, kz, 0.3, 0.3, 2.3, BRASS, { seg: 10 });
    for (const k of [-1, 1]) s.tube(ring(1, 14, (a, b) => [k * 1.32 + a * 1.32, kh + 3.4 + b * 1.05, kz]), 0.32, metal(CORAL, 0.4), { seg: 8, closed: true });
  });
}

/** The tail, straight up on its foot. It comes down towards +z. */
export function whaleTail(s: Sculpt) {
  s.tube([[0, -2.2, 0], [0, 1, 0.1], [0, 4.6, 0], [0, 8, 0]], [2.3, 1.75, 1.05, 0.7], HIDE, { seg: 16, smooth: 12, flat: 0.8 });
  s.tube([[0, -2.2, 0.55], [0, 1, 0.62], [0, 4.6, 0.36], [0, 8, 0.2]], [1.7, 1.25, 0.75, 0.55], BELLY, { seg: 14, smooth: 12, flat: 0.8 });
  s.tube(ring(1, 16, (a, b) => [a * 1.42, 3, b * 1.2]), 0.2, BRASS, { seg: 8, closed: true });
  const half: V2[] = [[0, 7.2], [1.2, 7.9], [3.4, 8.6], [5.6, 10.1], [6.3, 11.9], [4.6, 11.2], [2.2, 10.7], [0.6, 10.9], [0, 10.3]];
  s.slab(0, 0, 0, [...half, ...half.slice(1, -1).reverse().map(([x, y]): V2 => [-x, y])], 0.62, HIDE, { bevel: 0.2, smooth: true });
  s.both(() => s.tube([[1.2, 8.7, 0.36], [3.2, 9.4, 0.36], [5.2, 10.9, 0.34]], [0.16, 0.2, 0.08], DEEP, { seg: 6, smooth: 8 }));
  s.slab(0, 0, 0.3, [[-0.9, 7.8], [0.9, 7.8], [2.6, 9.6], [0.4, 10.1], [-0.4, 10.1], [-2.6, 9.6]], 0.12, lighter(HIDE, 0.25), { bevel: 0 });
}

/** One of the three things to do, as a round sign. */
function badge(s: Sculpt, x: number, y: number, z: number, what: 'swim' | 'bike' | 'run', r = 0.62) {
  s.at(x, y, z, () => {
    s.at(0, 0, 0, () => s.cyl(0, -0.08, 0, r, r, 0.16, what === 'swim' ? TEAL : what === 'bike' ? CORAL : SUN, { seg: 20 }), { rx: Math.PI / 2 });
    if (!s.mid) return;
    s.at(0, 0, 0.1, () => {
      const line = (points: V3[], w = 0.055, closed = false) => s.tube(points, w, C.white, { seg: 5, closed, smooth: closed ? undefined : 8 });
      if (what === 'swim') {
        for (const h of [-0.24, -0.02]) line(Array.from({ length: 7 }, (_, i): V3 => [-0.4 + i * 0.133, h + (i % 2 ? 0.07 : -0.05), 0]));
        s.ball(0.16, 0.26, 0, [0.12, 0.12, 0.05], C.white, { seg: 8 });
        line([[-0.3, 0.13, 0], [-0.05, 0.3, 0], [0.08, 0.12, 0]], 0.06);
      } else if (what === 'bike') {
        for (const k of [-1, 1]) line(ring(0.17, 12, (a, b) => [k * 0.27 + a, -0.12 + b, 0]), 0.04, true);
        s.tube([[-0.27, -0.12, 0], [-0.1, 0.14, 0], [0.2, 0.14, 0], [0, -0.12, 0], [-0.27, -0.12, 0]], 0.035, C.white, { seg: 5 });
        s.tube([[0.27, -0.12, 0], [0.18, 0.26, 0], [0.32, 0.3, 0]], 0.035, C.white, { seg: 5 });
      } else {
        s.slab(0, 0, 0, [[-0.36, -0.2], [0.4, -0.2], [0.42, -0.06], [0.12, 0.04], [-0.04, 0.26], [-0.14, 0.18], [-0.36, 0.22]], 0.08, NAVY, { bevel: 0 });
        s.box(0.02, -0.29, 0, 0.82, 0.08, 0.1, C.white, { bevel: 0 });
      }
    });
  });
}

function arch(s: Sculpt, half: number, high: number, color: Paint, stripe: Paint) {
  const n = 12, at = (k: number): V3 => { const a = Math.PI * (k - 0.5); return [Math.sin(a) * half, high * Math.min(1, Math.cos(a) ** 0.55), 0]; };
  for (let i = 0; i < n; i++) s.tube([at(i / n), at((i + 0.5) / n), at((i + 1) / n)], 0.42, i % 2 ? color : stripe, { seg: 12, caps: 'none' });
}
/** Where people come on: all three badges. */
export function bayArch(s: Sculpt) {
  arch(s, 2.75, 5, TEAL, C.white);
  s.box(0, 4.55, 0.42, 4.6, 1.5, 0.12, NAVY, { bevel: 0.06 });
  (['swim', 'bike', 'run'] as const).forEach((what, i) => { badge(s, (i - 1) * 1.45, 5.3, 0.56, what); s.at(0, 0, 0, () => badge(s, (i - 1) * 1.45, 5.3, 0.4, what), { ry: Math.PI }); });
}
/** Where the bikes go out. */
export function bikeArch(s: Sculpt) {
  arch(s, 5.6, 5.2, CORAL, C.white);
  for (const k of [0, Math.PI]) s.at(0, 0, 0, () => badge(s, 0, 5.3, 0.5, 'bike', 1.15), { ry: k });
}

/** Six metres of rail, along x. */
export function bikeRack(s: Sculpt) {
  const steel = metal(0xb9c2c9, 0.6);
  s.tube([[-3, 0.62, 0], [3, 0.62, 0]], 0.045, steel, { seg: 6 });
  s.tube([[-3, 0.12, 0], [3, 0.12, 0]], 0.035, steel, { seg: 5 });
  for (const x of [-2.9, 0, 2.9]) { s.tube([[x, 0, -0.32], [x, 0.62, 0], [x, 0, 0.32]], 0.04, steel, { seg: 5 }); }
  if (s.mid) for (const x of [-2.9, 2.9]) s.ball(x, 0.7, 0, 0.09, CORAL, { seg: 7 });
}

/** A bike for somebody 1.7 m tall with short legs. It looks along +z, and the saddle is 0.68 up. */
export function bicycle(s: Sculpt) {
  const r = 0.3, back = -0.46, front = 0.5, paint = primary(1), hubs = metal(0xc9d1d6, 0.7);
  for (const z of [back, front]) s.moving(Motion.roll, [0, r, z], () => {
    s.tube(ring(r - 0.03, s.fine ? 18 : s.mid ? 11 : 7, (a, b) => [0, r + a, z + b]), 0.035, RUBBER, { seg: s.fine ? 7 : 5, closed: true });
    if (s.fine) s.tube(ring(r - 0.07, 16, (a, b) => [0, r + a, z + b]), 0.014, hubs, { seg: 4, closed: true });
    const spokes = s.fine ? 5 : s.mid ? 2 : 0;
    for (let i = 0; i < spokes; i++) { const a = (i / spokes) * Math.PI, x = Math.sin(a) * (r - 0.05), y = Math.cos(a) * (r - 0.05); s.tube([[0, r + x, z + y], [0, r - x, z - y]], 0.008, hubs, { seg: 3, caps: 'none' }); }
    if (s.mid) s.at(0, r, z, () => s.cyl(0, -0.05, 0, 0.04, 0.04, 0.1, hubs, { seg: 7 }), { rz: Math.PI / 2 });
  });
  const bar = (points: V3[], w = 0.028, p: Paint = paint) => s.tube(points, w, p, { seg: s.fine ? 7 : 4 });
  const crank: V3 = [0, 0.27, -0.03], seat: V3 = [0, 0.6, -0.17], head: V3 = [0, 0.62, 0.33];
  bar([crank, seat]);
  bar([seat, head]);
  bar([crank, head], 0.032);
  s.both(() => { bar([[0.03, 0.27, -0.03], [0.045, r, back]], 0.018); bar([[0.02, 0.58, -0.17], [0.045, r, back]], 0.016); bar([[0.045, r, front], [0.045, 0.52, 0.36], [0, 0.6, 0.335]], 0.02); });
  bar([[0, 0.6, 0.335], [0, 0.82, 0.29]], 0.024, hubs);
  bar([[-0.23, 0.82, 0.2], [-0.2, 0.84, 0.32], [0, 0.82, 0.31], [0.2, 0.84, 0.32], [0.23, 0.82, 0.2]], 0.022, RUBBER);
  s.ball(0, 0.68, -0.19, [0.085, 0.05, 0.15], RUBBER, { seg: 9 });
  if (!s.mid) return;
  s.at(0.045, 0.27, -0.03, () => s.cyl(0, -0.01, 0, 0.085, 0.085, 0.02, hubs, { seg: 12, bevel: 0 }), { rz: Math.PI / 2 });
  s.both((k) => { bar([[0.06, 0.27, -0.03], [0.08, 0.27 + k * 0.03, -0.03 + k * 0.12]], 0.014, hubs); s.box(0.13, 0.255 + k * 0.03, -0.03 + k * 0.12, 0.09, 0.025, 0.07, RUBBER, { bevel: 0 }); });
  s.ball(0, 0.72, 0.4, [0.05, 0.05, 0.04], lit(0xfff0b8), { seg: 8 });
  s.box(0, 0.44, 0.47, 0.16, 0.16, 0.015, C.white, { bevel: 0 });
}

/** The ramp for the jump. People leave it at the origin, along +z. */
export function kicker(s: Sculpt) {
  const long = KICKER.to - KICKER.from, h = KICKER.h, half = 1.75, n = 6;
  s.at(0, 0, 0, () => s.slab(0, 0, 0, [[0, 0], [-long, 0], [0, h - 0.03]], half * 2 - 0.1, NAVY, { bevel: 0 }), { ry: -Math.PI / 2 });
  for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n; s.sheet([-half, h * a, -long * (1 - a)], [half, h * a, -long * (1 - a)], [half, h * b, -long * (1 - b)], [-half, h * b, -long * (1 - b)], i % 2 ? CORAL : 0xfaf5e8); }
  s.both(() => s.tube([[half, 0.05, -long], [half, h, 0]], 0.09, SUN, { seg: 7 }));
}

/** The big wheel stands on the origin, and the small one further along z. */
export function pennyFarthing(s: Sculpt) {
  const { r, small } = PENNY, far = small.z - PENNY.z, frame = metal(0xb8342c, 0.35), rim = metal(0xe2ab45, 0.7);
  const wheel = (z: number, r: number, thick: number, spokes: number) => {
    const n = s.fine ? 40 : s.mid ? 26 : 16;
    s.tube(ring(r - thick, n, (a, b) => [0, r + a, z + b]), thick, RUBBER, { seg: 9, closed: true });
    s.tube(ring(r - thick * 2.1, n, (a, b) => [0, r + a, z + b]), thick * 0.55, rim, { seg: 6, closed: true });
    for (let i = 0; i < spokes; i++) { const a = (i / spokes) * Math.PI, x = Math.sin(a) * (r - thick * 2), y = Math.cos(a) * (r - thick * 2); s.tube([[0, r + x, z + y], [0, r - x, z - y]], thick * 0.16, metal(0xd6dde0, 0.7), { seg: 4, caps: 'none' }); }
    s.at(0, r, z, () => s.cyl(0, -thick * 2.4, 0, thick * 1.5, thick * 1.5, thick * 4.8, rim, { seg: 14 }), { rz: Math.PI / 2 });
  };
  wheel(0, r, 0.42, s.mid ? 12 : 7);
  wheel(far, small.r, 0.3, s.mid ? 6 : 3);
  // The fork, the handlebars, the saddle, and the one long bend of the frame.
  s.both(() => {
    s.tube([[0.95, r, 0], [0.85, r * 1.6, 0.05], [0.25, r * 2 + 1.1, 0.2]], 0.24, frame, { seg: 9, smooth: 10 });
    s.tube([[0.6, small.r, far], [0.5, small.r + 1.6, far - 1.4], [0.1, small.r + 2.9, far - 2.6]], 0.2, frame, { seg: 8, smooth: 8 });
    s.tube([[0, r * 2 + 2.6, 0.2], [1.6, r * 2 + 2.7, 0.3], [2.4, r * 2 + 2.1, 0.9]], 0.17, metal(0x3a3f47, 0.5), { seg: 8, smooth: 8 });
    s.ball(2.45, r * 2 + 1.95, 1.05, 0.34, C.woodDark, { seg: 9 });
    // Legs, so that it can never fall over. They stand well out of the lane.
    s.tube([[0.9, r, 0], [2.6, 0, -4.4]], 0.17, metal(0x3a3f47, 0.4), { seg: 7 });
    s.tube([[0.9, r, 0], [2.6, 0, 4.4]], 0.17, metal(0x3a3f47, 0.4), { seg: 7 });
    for (const z of [-4.4, 4.4]) s.cyl(2.6, 0, z, 0.6, 0.45, 0.4, 0xcfc6b4, { seg: 10 });
    s.tube([[0.9, r, 0], [1.6, r + (1.7), 0.8]], 0.14, rim, { seg: 7 });
    s.box(1.9, r + 1.6, 0.85, 0.75, 0.2, 0.5, RUBBER, { bevel: 0.05 });
    // Sandbags against its small wheel.
    for (const z of [-0.8, 0.8]) s.ball(0.75, 0.25, far + z, [0.5, 0.28, 0.75], 0xd9c39a, { seg: 9 });
  });
  const spine: V3[] = [[0, r * 2 + 1, 0.3], [0, r * 2 + 0.55, 4], [0, r * 1.74, 7.6], [0, r * 1.25, 9.9], [0, r * 0.84, 12], [0, small.r + 2.9, far - 2.6]];
  s.tube(spine, [0.36, 0.42, 0.42, 0.38, 0.34, 0.3], frame, { seg: 11, smooth: 26 });
  s.tube([[0, r * 2 + 0.8, 0.2], [0, r * 2 + 2.7, 0.2]], 0.24, frame, { seg: 9 });
  s.tube([[0, r * 2 + 0.7, 2.2], [0, r * 2 + 1.35, 2.7], [0, r * 2 + 1.2, 4.2]], 0.1, metal(0x3a3f47, 0.5), { seg: 6, smooth: 6 });
  s.ball(0, r * 2 + 1.5, 3, [0.62, 0.3, 1.15], 0x8a5636, { seg: 14 });
  // A lamp in front that is lit at night, lanterns down the frame, and a flag on top.
  s.ball(0, r * 2 + 2.2, -0.55, 0.55, lit(0xffe2a0), { seg: 14 });
  s.cyl(0, r * 2 + 2.6, 2.2 - 2, 0.07, 0.05, 3.2, C.white, { seg: 6 });
  s.moving(Motion.flag, [0, r * 2 + 5.2, 0.2], () => s.cloth(6, 3, (u, v) => [0.05 + u * 2.6, r * 2 + 5.7 - v * 1.3 * (1 - u * 0.55) - u * 0.3, 0.2], TEAL));
  if (s.mid) for (const [y, z] of [[r * 1.74, 7.6], [r * 1.25, 9.9], [r * 0.84, 12]] as const) { s.tube([[0, y, z], [0, y - 0.8, z]], 0.03, C.ink, { seg: 4 }); s.ball(0, y - 1.05, z, 0.27, lit(0xffc46b), { seg: 9 }); }
}

/** Leave your bike here. */
export function bikeSign(s: Sculpt) {
  s.both(() => s.cyl(0.8, 0, 0, 0.08, 0.07, 2.4, C.woodDark, { seg: 7 }));
  s.box(0, 1.1, 0, 2.2, 1.3, 0.12, NAVY, { bevel: 0.05 });
  badge(s, -0.45, 1.75, 0.1, 'bike', 0.5);
  s.slab(0.62, 1.75, 0.1, [[-0.32, 0.12], [0, 0.12], [0, 0.34], [0.36, 0], [0, -0.34], [0, -0.12], [-0.32, -0.12]], 0.08, C.white, { bevel: 0 });
}
