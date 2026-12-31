import type { Vec3 } from '../../shared/layout';
import { over } from '../sim/cheesePath';
import { Curve } from '../sim/curve';
import { BRIDGES } from './plan';

/** The footpath from the end of the road to the bridge to the Wilds, seen on the map. */
const THROUGH: readonly (readonly [x: number, z: number])[] = [[-54, -3640], [-54, -3654], [-61, -3678], [-56, -3704], [-58, -3724]];

const { from } = BRIDGES.wobbly;
export const HILL_LINE = new Curve([...THROUGH, [from.x, from.z] as const].map(([x, z]) => ({ x, y: 0, z })));
/** A point every few metres, on the ground. */
export const HILL_PATH: readonly Vec3[] = Array.from({ length: Math.ceil(HILL_LINE.length / 3) }, (_, i) => { const { x, z } = HILL_LINE.at(i * 3); return { x, y: over(x, z) + 0.06, z }; });
