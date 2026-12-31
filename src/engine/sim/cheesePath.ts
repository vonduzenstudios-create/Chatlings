import { Curve } from './curve';
import { byHill, hillHeight } from './cheeseHill';
import { groundHeight } from './land';
import { RAIL } from './rail';
import type { Vec3 } from '../../shared';

/** The way home from Cheese Mountain on foot: down the run, out of the bowl, over the railway, and through the hills to the road in the west. */

/** Metres between two points, close enough to follow the ground. */
const APART = 3;
/** The land is drawn in flat pieces, so the path has to lie on the highest of what is round it. */
const over = (x: number, z: number) => Math.max(...[[0, 0], [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]].map(([dx, dz]) => groundHeight(x + dx, z + dz)));

/** Down the middle of the grass, from the castle gate to where the footpath leaves it. */
export const RUN_DOWN: Vec3[] = Array.from({ length: 32 }, (_, i) => { const s = -12 + i * 5.8, { x, z } = byHill(s, 0); return { x, y: hillHeight(s, 0), z }; });

const P = (x: number, z: number) => ({ x, y: 0, z });
/** Where it goes over the rails. */
const CROSSES = { x: -906, z: RAIL.at(RAIL.nearest(-906, -413, 20)!.s).z };
export const HOMEWARD_LINE = new Curve([byHill(168, -8), P(-894.5, -547), P(-898, -530), P(-902, -490), P(-908, -450), P(CROSSES.x, CROSSES.z), P(-900, -372), P(-886, -310), P(-892, -240), P(-900, -170), P(-897, -120), P(-900, -91)]);
const PIECES = Math.round(HOMEWARD_LINE.length / APART);
/** The footpath, from the bowl to the road. */
export const HOMEWARD: Vec3[] = Array.from({ length: PIECES + 1 }, (_, i) => { const { x, z } = HOMEWARD_LINE.at((i / PIECES) * HOMEWARD_LINE.length); return { x, y: over(x, z) + 0.06, z }; });
/** Where it goes over the rails. */
export const LEVEL_CROSSING = (() => { const { x, z } = CROSSES; return { x, z, rail: RAIL.nearest(x, z, 6)!.s }; })();
