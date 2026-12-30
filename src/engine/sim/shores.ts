import { between, type Rng } from './rng';

/**
 * The outlines of the smaller islands and of the new continents. Each has a shape of its own: a few arms and bulges that stick out, bays between
 * them, and small bumps all along. No three.js in here: the ground, what grows on it and the shaders of the sea all go by the same table.
 */

const TAU = Math.PI * 2;
/** Where an island bulges out (`by` above 0) or has a bay: 0 is south and a quarter turn is east. `wide` is about half as wide as it is, in radians. */
export type Bulge = readonly [at: number, by: number, wide: number];

export interface Shore {
  /** How far the water's edge is from the middle, in a direction. */
  at(angle: number): number;
  /** Metres out to sea, or inland, below 0, for a place seen from the middle. */
  off(dx: number, dz: number): number;
  /** The furthest that it gets anywhere. */
  most: number;
  /** For the sea: how far it is in `SHORE_STEPS` directions, and how much closer the edge really is than it looks from the middle, where it runs aslant. */
  table: Float32Array;
}
export const SHORE_STEPS = 512;

/** The shape of an island `size` metres large, but no more than `limit` anywhere. What stands near the edge of an island decides where a bay may be. */
export function shoreOf(size: number, seed: number, bulges: readonly Bulge[], limit = Infinity): Shore {
  const far = (a: number) => {
    let k = 1 + 0.022 * Math.sin(5 * a + seed) + 0.014 * Math.sin(9 * a + seed * 2.3) + 0.009 * Math.sin(16 * a + seed * 3.7) + 0.005 * Math.sin(27 * a + seed * 5);
    for (const [at, by, wide] of bulges) { const off = Math.atan2(Math.sin(a - at), Math.cos(a - at)) / wide; k += by * Math.exp(-off * off); }
    return k;
  };
  const table = new Float32Array(SHORE_STEPS * 2);
  let most = 0;
  for (let i = 0; i < SHORE_STEPS; i++) {
    const a = (i / SHORE_STEPS) * TAU, d = far(a), slant = (far(a + 0.02) - far(a - 0.02)) / 0.04 / d;
    table[i * 2] = d;
    table[i * 2 + 1] = 1 / Math.hypot(1, slant);
    most = Math.max(most, d);
  }
  const r = Math.min(size, limit / most);
  for (let i = 0; i < SHORE_STEPS; i++) table[i * 2] *= r;
  const look = (angle: number, k: 0 | 1) => {
    const u = ((angle / TAU) % 1 + 1) * SHORE_STEPS, i = Math.floor(u), t = u - i;
    return table[(i % SHORE_STEPS) * 2 + k] * (1 - t) + table[((i + 1) % SHORE_STEPS) * 2 + k] * t;
  };
  return {
    table, most: most * r,
    at: (angle) => look(angle, 0),
    off: (dx, dz) => { const a = Math.atan2(dx, dz); return (Math.hypot(dx, dz) - look(a, 0)) * look(a, 1); },
  };
}

/** Arms, bulges and bays that nobody has drawn: one long arm, one or two bays that cut deep, and something broad and low to finish it off. */
export function anyShape(r: Rng): Bulge[] {
  const arm = r() * TAU, side = r() < 0.5 ? 1 : -1, out: Bulge[] = [[arm, between(r, 0.4, 0.8), between(r, 0.24, 0.34)]];
  // A bay beside the arm makes a hook of it.
  out.push([arm + side * between(r, 0.75, 1.1), -between(r, 0.18, 0.34), between(r, 0.26, 0.42)]);
  if (r() < 0.6) out.push([arm + side * between(r, 1.7, 2.3), between(r, 0.2, 0.5), between(r, 0.26, 0.45)]);
  if (r() < 0.6) out.push([arm - side * between(r, 1.2, 1.9), -between(r, 0.14, 0.28), between(r, 0.25, 0.45)]);
  out.push([arm + Math.PI + between(r, -0.5, 0.5), between(r, -0.12, 0.3), between(r, 0.5, 0.9)]);
  return out;
}
