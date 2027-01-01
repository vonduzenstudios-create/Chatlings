import type { Vec3 } from '../../shared';
import { Curve, type OnCurve } from './curve';
import { RAIL_Z } from './rail';

/**
 * The streets: lanes that wind from corner to corner. The path network, the pictures, the traffic, the sound of
 * footsteps and street fights all read them from here. Out-of-town ways are dirt tracks, which world.ts lays.
 */

export const ROAD_WIDTH = 5;
/** The pavement along each side. */
export const PAVEMENT_WIDTH = 1.75;
/** Where the two streets to the sea end, on the sand, and where they cross the railway. */
export const ROAD_END_Z = 42;
export const CROSSINGS = [0, 24];

type At = readonly [x: number, z: number];

/** Where streets meet or end. */
export const CORNERS = {
  // Along the shore. The town square lies behind the gardens north of it, and no street leads through it.
  station: [-24, 26], south: [0, 26], shore: [24, 26], sand: [0, ROAD_END_Z], pier: [24, ROAD_END_Z],
  // The ends of town, by the scrapyard and past the kitchen.
  west: [-71, 14.5], east: [82, 0],
  // Round the back of the houses on the square.
  farWest: [-73, -13], hillWest: [-57.4, -94.2], north: [0, -114.5], bend: [66, -105], farEast: [82, -78],
} as const satisfies Record<string, At>;
export type Corner = keyof typeof CORNERS;

export interface Street { from: Corner; to: Corner; line: Curve }

const LAID: [from: Corner, to: Corner, through?: At[]][] = [
  ['west', 'station', [[-65, 22], [-54, 25.6], [-42, 26]]],
  ['station', 'south'],
  ['south', 'shore'],
  ['shore', 'east', [[48, 26], [62, 26.3], [74.5, 27.2], [84, 21.9], [85.5, 11.5]]],
  ['south', 'sand'],
  ['shore', 'pier'],
  ['hillWest', 'north', [[-46.6, -103.6], [-34, -110.2], [-18, -114]]],
  ['north', 'bend', [[18, -116], [36, -116.2], [54, -112.4]]],
  ['bend', 'farEast', [[76, -94]]],
  ['farEast', 'east', [[83.6, -62], [82.6, -46], [83.4, -30], [83.6, -12]]],
  ['hillWest', 'farWest', [[-63.4, -82], [-66, -68], [-66.2, -50], [-68.6, -31]]],
  ['farWest', 'west', [[-75, 2]]],
];

const point = ([x, z]: At): Vec3 => ({ x, y: 0, z });

/** Every stretch that cars can drive on, from one corner to the next. */
export const STREETS: Street[] = LAID.map(([from, to, through = []]) => ({ from, to, line: new Curve([CORNERS[from], ...through, CORNERS[to]].map(point)) }));

/** Do streets go on from here, other than this one? */
export const streetsAt = (corner: Corner) => STREETS.filter((s) => s.from === corner || s.to === corner);

export interface OnStreet extends OnCurve { street: number; /** Metres from the middle of the street. */ d: number }

/** The nearest point of any street within some metres, or null. */
export function nearestStreet(x: number, z: number, within: number): OnStreet | null {
  let best: OnStreet | null = null;
  STREETS.forEach(({ line }, street) => {
    const near = line.nearest(x, z, best?.d ?? within);
    if (near) best = { ...near, street };
  });
  return best;
}

/** Every metre and a half of every street, by the square of the map that it touches, so that asking about one point is quick. */
const CELL = 4, REACH = ROAD_WIDTH / 2 + 4;
const near = new Map<number, number[]>();
const keyOf = (i: number, j: number) => i * 1024 + j;
for (const { line } of STREETS) line.points.slice(1).forEach((b, k) => {
  const a = line.points[k];
  const cell = (v: number) => Math.floor(v / CELL);
  for (let i = cell(Math.min(a.x, b.x) - REACH); i <= cell(Math.max(a.x, b.x) + REACH); i++) for (let j = cell(Math.min(a.z, b.z) - REACH); j <= cell(Math.max(a.z, b.z) + REACH); j++) {
    const key = keyOf(i, j), list = near.get(key);
    if (list) list.push(a.x, a.z, b.x, b.z);
    else near.set(key, [a.x, a.z, b.x, b.z]);
  }
});

/** Is this point on a street, or within `margin` metres of its edge? Margins go up to four metres. */
export function onStreet(x: number, z: number, margin = 0): boolean {
  const list = near.get(keyOf(Math.floor(x / CELL), Math.floor(z / CELL)));
  // The two that lead to the sea end square, at the edge of the sand.
  if (!list || z > ROAD_END_Z + margin) return false;
  const reach = (ROAD_WIDTH / 2 + margin) ** 2;
  for (let i = 0; i < list.length; i += 4) {
    const ax = list[i], az = list[i + 1], dx = list[i + 2] - ax, dz = list[i + 3] - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    if ((ax + dx * t - x) ** 2 + (az + dz * t - z) ** 2 < reach) return true;
  }
  return false;
}

/** Is this where a street crosses the railway? */
export const onCrossing = (x: number, z: number, margin = 0) => Math.abs(z - RAIL_Z) < 1.6 + margin && CROSSINGS.some((c) => Math.abs(x - c) < 4.2 + margin);
