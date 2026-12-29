import { arcSeats, rowSeats, type Seat } from '../sim/seats';
import type { Blocker } from '../sim/world';
import { LAP, onTrack } from './track';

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
  /** The tips of its petals in front, and their highest point. */
  roof: { r0: 22.5, r1: 42, y0: 20.5, y1: 25.6 },
  /** It is built in slices, all alike. */
  bays: 9,
};
export const EAST_BAY = (EAST.to - EAST.from) / EAST.bays;

/** The gates that the track goes through, metres from the start line. They have 13 m free between their towers. */
export const GATES = [-41, 22];
/** From the middle of the track to the middle of either tower, how wide those are, and how high it is under the beam. */
export const GATE = { half: 8.2, tower: 3.4, under: 8.6, h: 15 };
/** The arch over the line, with 10.4 m free between its posts, and its board above them. */
export const FINISH = { post: 5.6, under: 6, board: { w: 10.4, h: 2.9 } };
/** The tower with the flame, south of the stand in the east. */
export const FLAME = { x: 122.5, z: 5.5, half: 3.6, h: 45, /** Where it burns, out of the heel of the shoe. */ y: 35.1, back: 3.3 };

/** Where stairs go up between the seats: in the middle of some of the slices. */
export const EAST_AISLES = [-2, 0, 2].map((i) => Math.PI / 2 + i * EAST_BAY);
export const WEST_BAYS = 7;
export const WEST_AISLES = [1, 3, 5].map((i) => WEST.z0 + ((i + 0.5) * (WEST.z1 - WEST.z0)) / WEST_BAYS);

const lower = arcSeats({ x: EAST.x, z: EAST.z, from: EAST.from + 0.02, to: EAST.to - 0.02, ...EAST.lower });
const upper = arcSeats({ x: EAST.x, z: EAST.z, from: EAST.from + 0.02, to: EAST.to - 0.02, ...EAST.upper });
const inAisle = (s: Seat) => {
  const a = Math.atan2(s.x - EAST.x, s.z - EAST.z), r = Math.hypot(s.x - EAST.x, s.z - EAST.z);
  return EAST_AISLES.some((b) => Math.abs(a - b) * r < 0.75);
};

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
  for (const s of GATES) for (const side of [-1, 1]) {
    const p = onTrack(s < 0 ? s + LAP : s, side * GATE.half);
    if (Math.hypot(x - p.x, z - p.z) < GATE.tower * 0.68 + margin) return true;
  }
  const a = Math.atan2(x - EAST.x, z - EAST.z), r = Math.hypot(x - EAST.x, z - EAST.z), aside = (margin + 0.4) / r;
  return r > EAST.wall - margin && r < EAST.back + 0.6 + margin && a > EAST.from - aside && a < EAST.to + aside;
}

/** What a camera can't look through. The seats rise towards the back, so there are three steps of them. */
export function stadiumBlockers(): Blocker[] {
  const out: Blocker[] = [
    { x0: FLAME.x - 3.4, x1: FLAME.x + 3.4, z0: FLAME.z - 3.4, z1: FLAME.z + 3.4, h: 29 },
    { x0: FLAME.x - 5, x1: FLAME.x + 5, z0: FLAME.z - 6.5, z1: FLAME.z + 6.5, from: 28, h: FLAME.h },
  ];
  // The towers of the gates, their beams, and the board over the line.
  for (const s of GATES) for (const side of [-1, 1]) out.push(upright(s, side * GATE.half, GATE.tower, GATE.tower, GATE.h));
  for (const s of GATES) out.push(upright(s, 0, GATE.half * 2, 1.4, GATE.under + 4.6, GATE.under));
  for (const side of [-1, 1]) out.push(upright(0, side * FINISH.post, 0.9, 0.9, FINISH.under));
  out.push(upright(0, 0, FINISH.post * 2 + 1, 1.2, FINISH.under + 7.6, FINISH.under));
  const { front, back, z0, z1 } = WEST, w = (front - back) / 3;
  for (let i = 0; i < 3; i++) out.push({ x0: front - w * (i + 1), x1: front - w * i + 0.2, z0, z1, h: i === 2 ? WEST.top : 3 + i * 1.7 });
  out.push({ x0: back - 0.5, x1: front + 0.4, z0: z0 - 0.4, z1: z1 + 0.4, from: WEST.eaves - 0.8, h: WEST.top + 0.6 });
  // The curved one, in slices that stand askew.
  const slices = EAST.bays, wide = EAST_BAY;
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

/** Something that stands across the track. */
function upright(s: number, u: number, w: number, d: number, h: number, from?: number): Blocker {
  const { x, z, heading } = onTrack(s < 0 ? s + LAP : s, u), sin = Math.sin(heading), cos = Math.cos(heading);
  const rx = (Math.abs(w * cos) + Math.abs(d * sin)) / 2, rz = (Math.abs(w * sin) + Math.abs(d * cos)) / 2;
  return { x0: x - rx, x1: x + rx, z0: z - rz, z1: z + rz, h, ...(from === undefined ? {} : { from }), askew: { x, z, sin, cos, w, d } };
}

/** A piece of a ring, as a box that stands askew. */
export function askew(x: number, z: number, a: number, r0: number, r1: number, wide: number, h: number, from?: number): Blocker {
  const mid = (r0 + r1) / 2, cx = x + Math.sin(a) * mid, cz = z + Math.cos(a) * mid, sin = Math.sin(a), cos = Math.cos(a), w = wide * r1, d = r1 - r0;
  const rx = (Math.abs(w * cos) + Math.abs(d * sin)) / 2, rz = (Math.abs(w * sin) + Math.abs(d * cos)) / 2;
  return { x0: cx - rx, x1: cx + rx, z0: cz - rz, z1: cz + rz, h, ...(from === undefined ? {} : { from }), askew: { x: cx, z: cz, sin, cos, w, d } };
}
