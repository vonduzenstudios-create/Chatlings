/**
 * The outlines of the smaller islands. Each has a shape of its own: a few arms and bulges that stick out, bays between them, and small bumps
 * all along. No three.js in here: the ground, what grows on it and the shaders of the sea all go by the same table.
 */

const TAU = Math.PI * 2;
/** Where an island bulges out (`by` above 0) or has a bay: 0 is south and a quarter turn is east. `wide` is about half as wide as it is, in radians. */
export type Bulge = readonly [at: number, by: number, wide: number];

export interface Shore {
  /** How far the water's edge is from the middle, in a direction. */
  at(angle: number): number;
  /** The furthest that it gets anywhere. */
  most: number;
  /** For the sea: how far it is in `SHORE_STEPS` directions, and how much closer the edge really is than it looks from the middle, where it runs aslant. */
  table: Float32Array;
}
export const SHORE_STEPS = 512;

/** The shape of an island `r` metres large. What stands near the edge of an island decides where a bay may be. */
export function shoreOf(r: number, seed: number, bulges: readonly Bulge[]): Shore {
  const far = (a: number) => {
    let k = 1 + 0.022 * Math.sin(5 * a + seed) + 0.014 * Math.sin(9 * a + seed * 2.3) + 0.009 * Math.sin(16 * a + seed * 3.7) + 0.005 * Math.sin(27 * a + seed * 5);
    for (const [at, by, wide] of bulges) { const off = Math.atan2(Math.sin(a - at), Math.cos(a - at)) / wide; k += by * Math.exp(-off * off); }
    return r * k;
  };
  const table = new Float32Array(SHORE_STEPS * 2);
  let most = 0;
  for (let i = 0; i < SHORE_STEPS; i++) {
    const a = (i / SHORE_STEPS) * TAU, d = far(a), slant = (far(a + 0.02) - far(a - 0.02)) / 0.04 / d;
    table[i * 2] = d;
    table[i * 2 + 1] = 1 / Math.hypot(1, slant);
    most = Math.max(most, d);
  }
  return {
    table, most,
    at(angle) {
      const u = ((angle / TAU) % 1 + 1) * SHORE_STEPS, i = Math.floor(u), t = u - i;
      return table[(i % SHORE_STEPS) * 2] * (1 - t) + table[((i + 1) % SHORE_STEPS) * 2] * t;
    },
  };
}
