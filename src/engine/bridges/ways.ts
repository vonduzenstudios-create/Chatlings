import type { Vec3 } from '../../shared/layout';
import { over } from '../sim/cheesePath';
import { Curve } from '../sim/curve';
import { BRIDGES } from './plan';

/** The footpath from the finish of the cheese roll through the hills to the bridge to the Wilds, seen on the map. */
const THROUGH: readonly (readonly [x: number, z: number])[] = [[-141, -183], [-160, -168], [-190, -176], [-206, -204], [-196, -240], [-176, -276], [-160, -310], [-132, -340], [-104, -352]];

const { from } = BRIDGES.wobbly;
const line = new Curve([...THROUGH, [from.x, from.z] as const].map(([x, z]) => ({ x, y: 0, z })));
/** A point every few metres, on the ground. */
export const HILL_PATH: readonly Vec3[] = Array.from({ length: Math.ceil(line.length / 3) }, (_, i) => { const { x, z } = line.at(i * 3); return { x, y: over(x, z) + 0.06, z }; });
