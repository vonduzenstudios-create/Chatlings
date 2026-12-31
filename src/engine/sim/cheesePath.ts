import { Curve } from './curve';
import { byHill, hillHeight } from './cheeseHill';
import { groundHeight } from './land';
import { sheet } from './atlas';
import type { Vec3 } from '../../shared';

/** The way home from Cheese Mountain on foot: down the run, out of the bowl, and through the hills to the road. */

/** Metres between two points, close enough to follow the ground. */
const APART = 3;
/** The land is drawn in flat pieces, so the path has to lie on the highest of what is round it. */
export const over = (x: number, z: number) => Math.max(...[[0, 0], [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]].map(([dx, dz]) => groundHeight(x + dx, z + dz)));

/** Down the middle of the grass, from the castle gate to where the footpath leaves it. */
export const RUN_DOWN: Vec3[] = Array.from({ length: 32 }, (_, i) => { const s = -12 + i * 5.8, { x, z } = byHill(s, 0); return { x, y: hillHeight(s, 0), z }; });

const P = (x: number, z: number) => ({ x, y: 0, z });
const ROAD = sheet('cheese');
export const HOMEWARD_LINE = new Curve([byHill(168, -8), ...[[-139, -160], [-150, -112], [-146, -60], [-138, -1]].map(([x, z]) => P(ROAD.x(x), ROAD.z(z)))]);
const PIECES = Math.round(HOMEWARD_LINE.length / APART);
/** The footpath, from the bowl to the road. */
export const HOMEWARD: Vec3[] = Array.from({ length: PIECES + 1 }, (_, i) => { const { x, z } = HOMEWARD_LINE.at((i / PIECES) * HOMEWARD_LINE.length); return { x, y: over(x, z) + 0.06, z }; });
