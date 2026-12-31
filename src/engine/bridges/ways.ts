import type { Vec3 } from '../../shared/layout';
import { over } from '../sim/cheesePath';
import { Curve } from '../sim/curve';
import { BRIDGES } from './plan';

/** The footpath from the edge of town past the forest, over the railway and through the hills to the bridge to the Wilds, seen on the map. */
const THROUGH: readonly (readonly [x: number, z: number])[] = [[42, -89], [40, -95], [39.6, -108], [39, -122], [36, -142], [27, -166], [20, -188], [14, -212], [20, -240], [16, -268], [9, -292], [14, -318], [12, -338]];

const { from } = BRIDGES.wobbly;
export const HILL_LINE = new Curve([...THROUGH, [from.x, from.z] as const].map(([x, z]) => ({ x, y: 0, z })));
/** A point every few metres, on the ground. */
export const HILL_PATH: readonly Vec3[] = Array.from({ length: Math.ceil(HILL_LINE.length / 3) }, (_, i) => { const { x, z } = HILL_LINE.at(i * 3); return { x, y: over(x, z) + 0.06, z }; });
