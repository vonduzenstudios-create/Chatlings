import type { ModelId } from '../../models/catalogue';
import { PLOTS } from '../sim/plots';

/**
 * The plan of the meadow: what stands where, where the animals graze and where people wait.
 * The fence and the gate are in the south, on the side of town. The other sides are open to the hills, where the animals come from.
 */

export type Point = { x: number; z: number };

const { x: X, z: Z, w: W, d: D, gate } = PLOTS.meadow;
const SOUTH = Z + D / 2, NORTH = Z - D / 2;

/** Where the animals graze. Nothing stands in here, so people and animals can go straight from anywhere to anywhere. */
export const FIELD = { x0: X - 18.5, x1: X + 18.5, z0: NORTH + 5, z1: SOUTH - 10.5 };
/** Out of sight behind the trees in the hills, and where the way from there comes into the meadow. */
export const WILDS: { from: Point; into: Point }[] = [
  { from: { x: X - 14, z: NORTH - 9 }, into: { x: X - 10, z: NORTH + 3 } },
  { from: { x: X + 3, z: NORTH - 10 }, into: { x: X + 2, z: NORTH + 3 } },
  { from: { x: X + 17, z: NORTH - 8 }, into: { x: X + 12, z: NORTH + 3 } },
  { from: { x: X + 34, z: Z - 6 }, into: { x: X + 20, z: Z - 5 } },
];

/** Along the fence, facing the animals. The first rows are by the middle, where the view is best. */
export const WAITS: (Point & { heading: number })[] = [6.6, 4.9, 3.2].flatMap((back, row) =>
  Array.from({ length: 28 }, (_, i) => ({ x: X - 19 + i * 1.4 + (row % 2) * 0.7, z: SOUTH - back }))
    // The way in from the gate stays free.
    .filter((p) => Math.abs(p.x - gate.x) > 1.3)
    .sort((a, b) => Math.abs(a.x - X) - Math.abs(b.x - X))
    .map((p) => ({ ...p, heading: Math.PI })));

const HALF_GATE = 1.9, RAIL = 2.05;
export const THINGS: { model: ModelId; x: number; z: number; yaw?: number; scale?: number }[] = [
  // The fence on the side of town, and a little way up both sides.
  ...Array.from({ length: Math.floor(W / RAIL) }, (_, i) => ({ model: 'fence' as const, x: X - W / 2 + 1 + i * RAIL, z: SOUTH - 0.4 })).filter((f) => Math.abs(f.x - gate.x) > HALF_GATE + RAIL / 2 - 0.3),
  ...[-1, 1].flatMap((side) => Array.from({ length: 6 }, (_, i) => ({ model: 'fence' as const, x: X + side * (W / 2 - 0.4), z: SOUTH - 1.4 - i * RAIL, yaw: Math.PI / 2 }))),
  ...[-1, 1].map((side) => ({ model: 'banner' as const, x: gate.x + side * (HALF_GATE + 0.3), z: SOUTH - 0.3 })),
  // Hay for the winter, and a trough's worth of barrels.
  { model: 'hay', x: X - 21, z: SOUTH - 14.5, yaw: 0.3 }, { model: 'hay', x: X - 21.2, z: SOUTH - 16.6, yaw: 1.4 }, { model: 'hay', x: X + 21, z: SOUTH - 15.5, yaw: 0.9 },
  { model: 'barrel', x: X + 20.9, z: SOUTH - 2.2 }, { model: 'crate', x: X + 20.7, z: SOUTH - 3.6, yaw: 0.4 }, { model: 'handcart', x: X + 20, z: SOUTH - 5.6, yaw: 2.6 },
  // Trees and stones round the edge.
  { model: 'tree_oak', x: X - 20.8, z: NORTH + 9, scale: 1.35 }, { model: 'tree_oak', x: X + 20.9, z: NORTH + 7, scale: 1.2 },
  { model: 'tree_oak', x: X - 3.5, z: NORTH + 1.2, scale: 1.15 }, { model: 'tree_pine', x: X - 15.5, z: NORTH + 1.2, scale: 1.2 }, { model: 'tree_pine', x: X + 7, z: NORTH + 1, scale: 1.3 },
  { model: 'rock', x: X - 7, z: NORTH + 1.8, scale: 1.3 }, { model: 'rock', x: X + 21, z: Z + 1, scale: 1.1 }, { model: 'stump', x: X + 16.5, z: NORTH + 1.6 },
  { model: 'bush', x: X - 19, z: NORTH + 2.6 }, { model: 'bush', x: X + 9.5, z: NORTH + 2 }, { model: 'bush', x: X - 21.3, z: Z + 2 }, { model: 'bush', x: X + 21.3, z: Z - 3 },
];
/** How many flowers and tufts of grass there are to walk through. */
export const FLOWERS = 60, TUFTS = 90;
export const GROUNDS = { x0: X - W / 2 + 0.8, x1: X + W / 2 - 0.8, z0: NORTH + 0.8, z1: SOUTH - 1 };
