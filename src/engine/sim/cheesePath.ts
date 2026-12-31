import { Curve } from './curve';
import { byHill, hillHeight } from './cheeseHill';
import { groundHeight } from './land';
import { RAIL } from './rail';
import type { Vec3 } from '../../shared';

/** The way home from Cheese Mountain on foot: down the run, out of the bowl, over the railway, and past the sky tower into town. */

/** Metres between two points, close enough to follow the ground. */
const APART = 3;
/** The land is drawn in flat pieces, so the path has to lie on the highest of what is round it. */
export const over = (x: number, z: number) => Math.max(...[[0, 0], [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]].map(([dx, dz]) => groundHeight(x + dx, z + dz)));

/** Down the middle of the grass, from the castle gate to where the footpath leaves it. */
export const RUN_DOWN: Vec3[] = Array.from({ length: 32 }, (_, i) => { const s = -12 + i * 5.8, { x, z } = byHill(s, 0); return { x, y: hillHeight(s, 0), z }; });

const P = (x: number, z: number) => ({ x, y: 0, z });
const LINE = new Curve([byHill(168, -8), P(-134.5, -177), P(-137.5, -165), P(-138, -153), P(-133.4, -141), P(-125.4, -135.4), P(-117.4, -129.8), P(-113.4, -120), P(-112.4, -106), P(-112, -90), P(-109, -80), P(-101.5, -74.2)]);
const PIECES = Math.round(LINE.length / APART);
/** The footpath, from the bowl to the sky tower. */
export const HOMEWARD: Vec3[] = Array.from({ length: PIECES + 1 }, (_, i) => { const { x, z } = LINE.at((i / PIECES) * LINE.length); return { x, y: over(x, z) + 0.06, z }; });
/** Where it goes over the rails. */
export const LEVEL_CROSSING = (() => { const { x, z } = P(-125.4, -135.4); return { x, z, rail: RAIL.nearest(x, z, 6)!.s }; })();
