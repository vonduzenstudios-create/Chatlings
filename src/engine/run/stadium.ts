import { arcSeats, rowSeats, type Seat } from '../sim/seats';
import type { Blocker } from '../sim/world';

/**
 * The Town Stadium, round the start and finish of the running track. A straight stand under a roof in the west, a tall
 * curved one in the east, a gate at either end, and a tower with a flame. No three.js in here: the models, the seats,
 * the cameras and the ground that people can walk on all go by these measures.
 */

/** The straight of the track runs along x = 109, and this is about the middle of it. */
export const STADIUM = { x: 109, z: -30 };

/** The stand in the west, straight. `front` is its first row, `back` its outer wall. */
export const WEST = { front: 102.9, back: 95.2, z0: -55, z1: -6, rows: 8, deep: 0.84, rise: 0.52, y: 1.15, eaves: 9.5, top: 13 };

/** The stand in the east, curved round a point of its own. Angles as everywhere: 0 is +z, a quarter turn is +x. */
export const EAST = {
  x: 104, z: -30, from: Math.PI / 2 - 0.93, to: Math.PI / 2 + 0.93,
  /** The wall in front, and the two tiers. */
  wall: 17.2,
  lower: { r: 18, rows: 13, deep: 0.92, rise: 0.5, y: 1.35 },
  upper: { r: 32.4, rows: 8, deep: 0.88, rise: 0.72, y: 10.2 },
  back: 40.4,
  /** The front edge of the roof, and its highest point at the back. */
  roof: { r0: 23, r1: 41.5, y0: 21, y1: 25 },
};

/** The gates that the track goes through, metres from the start line. They have 13 m free between their towers. */
export const GATES = [-41, 24];
export const GATE = { half: 7.4, tower: 3.4 };
/** The tower with the flame, south of the stand in the east. */
export const FLAME = { x: 122.5, z: 5.5, half: 3.6, h: 45, /** Where it burns. */ y: 41.2 };

const lower = arcSeats({ x: EAST.x, z: EAST.z, from: EAST.from + 0.02, to: EAST.to - 0.02, ...EAST.lower });
const upper = arcSeats({ x: EAST.x, z: EAST.z, from: EAST.from + 0.02, to: EAST.to - 0.02, ...EAST.upper });
// Three aisles go up between the seats.
const inAisle = (s: Seat) => {
  const a = Math.atan2(s.x - EAST.x, s.z - EAST.z), r = Math.hypot(s.x - EAST.x, s.z - EAST.z);
  return EAST_AISLES.some((b) => Math.abs(a - b) * r < 0.75);
};
export const EAST_AISLES = [-0.46, 0, 0.46].map((a) => Math.PI / 2 + a);
export const WEST_AISLES = [-43, -30.5, -18];

/** Everybody's seat, by stand. */
export function stadiumSeats() {
  const { front, z0, z1, rows, deep, rise, y } = WEST;
  const west = rowSeats({ x: front - 0.55, z: (z0 + z1) / 2, yaw: Math.PI / 2, wide: z1 - z0 - 1.2, rows, deep, rise, y });
  return {
    west: west.filter((s) => !WEST_AISLES.some((z) => Math.abs(s.z - z) < 0.75)),
    lower: lower.filter((s) => !inAisle(s)),
    upper: upper.filter((s) => !inAisle(s)),
  };
}

/** Is there a wall or a stand here? */
export function inStadium(x: number, z: number, margin = 0): boolean {
  if (x < WEST.front + 0.3 + margin && x > WEST.back - 0.4 - margin && z > WEST.z0 - 0.4 - margin && z < WEST.z1 + 0.4 + margin) return true;
  if (Math.abs(x - FLAME.x) < FLAME.half + margin && Math.abs(z - FLAME.z) < FLAME.half + margin) return true;
  const a = Math.atan2(x - EAST.x, z - EAST.z), r = Math.hypot(x - EAST.x, z - EAST.z), aside = (margin + 0.4) / r;
  return r > EAST.wall - margin && r < EAST.back + 0.6 + margin && a > EAST.from - aside && a < EAST.to + aside;
}

/** What a camera can't look through. The seats rise towards the back, so there are three steps of them. */
export function stadiumBlockers(): Blocker[] {
  const out: Blocker[] = [{ x0: FLAME.x - 3.4, x1: FLAME.x + 3.4, z0: FLAME.z - 3.4, z1: FLAME.z + 3.4, h: FLAME.h }];
  const { front, back, z0, z1 } = WEST, w = (front - back) / 3;
  for (let i = 0; i < 3; i++) out.push({ x0: front - w * (i + 1), x1: front - w * i + 0.2, z0, z1, h: i === 2 ? WEST.top : 3 + i * 1.7 });
  out.push({ x0: back - 0.5, x1: front + 0.4, z0: z0 - 0.4, z1: z1 + 0.4, from: WEST.eaves - 0.8, h: WEST.top + 0.6 });
  // The curved one, in slices that stand askew.
  const slices = 9, wide = (EAST.to - EAST.from) / slices;
  for (let i = 0; i < slices; i++) {
    const a = EAST.from + (i + 0.5) * wide;
    const slab = (r0: number, r1: number, h: number, from?: number) => out.push(askew(EAST.x, EAST.z, a, r0, r1, wide, h, from));
    slab(EAST.wall, 24, 4.6);
    slab(24, 31, 8.4);
    slab(31, EAST.back + 0.6, EAST.roof.y1);
    slab(EAST.roof.r0, 31, EAST.roof.y1, EAST.roof.y0 - 1);
  }
  return out;
}

/** A piece of a ring, as a box that stands askew. */
export function askew(x: number, z: number, a: number, r0: number, r1: number, wide: number, h: number, from?: number): Blocker {
  const mid = (r0 + r1) / 2, cx = x + Math.sin(a) * mid, cz = z + Math.cos(a) * mid, sin = Math.sin(a), cos = Math.cos(a), w = wide * r1, d = r1 - r0;
  const rx = (Math.abs(w * cos) + Math.abs(d * sin)) / 2, rz = (Math.abs(w * sin) + Math.abs(d * cos)) / 2;
  return { x0: cx - rx, x1: cx + rx, z0: cz - rz, z1: cz + rz, h, ...(from === undefined ? {} : { from }), askew: { x: cx, z: cz, sin, cos, w, d } };
}
