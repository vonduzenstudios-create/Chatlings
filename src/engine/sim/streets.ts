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
  // Along the shore.
  station: [-24, 26], south: [0, 26], dojo: [24, 26], sand: [0, ROAD_END_Z], pier: [24, ROAD_END_Z],
  // The ends of town, by the scrapyard and past the kitchen.
  west: [-70, 14], east: [81, 0],
  // Beside the square, and behind the town hall.
  squareWest: [-24, 0], squareEast: [24, 0], hallWest: [-27, -14], hallEast: [27, -14], hall: [0, -24],
  // The north of town.
  hillWest: [-37, -30], hillEast: [41, -25], farWest: [-73, -13], north: [-9, -57], bend: [53, -45], farEast: [75, -16],
} as const satisfies Record<string, At>;
export type Corner = keyof typeof CORNERS;

export interface Street { from: Corner; to: Corner; line: Curve }

const LAID: [from: Corner, to: Corner, through?: At[]][] = [
  ['west', 'station', [[-61, 21], [-50, 25], [-40, 26]]],
  ['station', 'south'],
  ['south', 'dojo'],
  ['dojo', 'east', [[48, 26], [62, 26.3], [73.5, 27], [83, 21.5], [85.5, 11.5]]],
  ['station', 'squareWest'],
  ['dojo', 'squareEast'],
  ['south', 'sand'],
  ['dojo', 'pier'],
  ['squareWest', 'hallWest', [[-24.8, -7]]],
  ['squareEast', 'hallEast', [[24.8, -7]]],
  ['hallWest', 'hall', [[-19, -20], [-9.5, -23.4]]],
  ['hall', 'hallEast', [[9.5, -23.4], [19, -20]]],
  ['hallWest', 'hillWest', [[-31, -22]]],
  ['hallEast', 'hillEast', [[33.5, -19.5]]],
  ['hillWest', 'north', [[-41.5, -39], [-38, -49], [-28.5, -55.5], [-18, -57.8]]],
  ['hillEast', 'bend', [[49, -34]]],
  ['bend', 'north', [[52, -56], [42, -64.5], [26, -66.5], [8, -62]]],
  ['hall', 'north', [[7.5, -32], [8, -43], [1, -52]]],
  ['hillWest', 'farWest', [[-50, -31.5], [-63, -25]]],
  ['farWest', 'west', [[-75, 2]]],
  ['squareWest', 'farWest', [[-35, 0.8], [-48, -3], [-60, -8.5]]],
  ['squareEast', 'east', [[37, -1.2], [51, -1], [66, -3.5]]],
  ['hillEast', 'farEast', [[53, -25.5], [65, -22.5]]],
  ['farEast', 'east', [[79.5, -8]]],
  ['bend', 'farEast', [[65, -49], [77.5, -43], [82, -30]]],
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
