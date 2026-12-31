import type { Landscape } from '../../shared';
import { sheet } from './atlas';
import { offCoast, sandAt } from './coast';
import { crownAt } from './crown';
import { groundHeight, noise } from './land';

/**
 * What kind of country each spot of the mainland is. The magic creatures live wherever their landscape is, so this file is all that they
 * know about the map: see places/mobHomes.ts. Whoever changes the land changes what is in here, and the creatures move by themselves.
 */

/** From here on the land is mountains, in metres above the sea. */
const HIGH = 20;
/** The town with its gardens, its forest and its stadium. The country begins outside it. */
const TOWN = { x0: -165, x1: 150, z0: -165, z1: 60 };
/** The red country round So Long Canyon, except for the long arm in the north. */
const RED = sheet('canyon');
const isRed = (x: number, z: number) => x < RED.x(-606) && z > RED.z(-462);

/** How thick the woods are here: above 0.05 trees stand close together. */
export const woodsAt = (x: number, z: number) => noise(x * 0.62 + 30, z * 0.62) + 0.35 * noise(x * 2.3, z * 2.3 + 9);

/** The landscape of a spot on the mainland. Null in the sea, on a cliff over it, and in town. */
export function landscapeAt(x: number, z: number): Landscape | null {
  const off = offCoast(x, z);
  if (off > -6 || (x > TOWN.x0 && x < TOWN.x1 && z > TOWN.z0 && z < TOWN.z1)) return null;
  if (sandAt(x, z) > 0.6 && off > -60) return 'sand';
  if (off > -14) return null;
  if (crownAt(x, z)) return 'snow';
  if (isRed(x, z)) return 'redrock';
  if (groundHeight(x, z) > HIGH) return 'mountains';
  return woodsAt(x, z) > 0.05 ? 'forest' : 'meadow';
}

const NAMES: Record<Landscape, string> = {
  forest: 'woods', mountains: 'mountains', snow: 'snowfields', redrock: 'red rocks', sand: 'dunes', marsh: 'marshes', moor: 'moors', fields: 'fields', meadow: 'meadows',
};
/** What people call the country round a spot. Reads after "in". */
export function regionAt(x: number, z: number): string {
  const name = NAMES[landscapeAt(x, z) ?? 'meadow'];
  return `the ${x < TOWN.x0 ? 'western' : x > TOWN.x1 ? 'eastern' : 'northern'} ${name}`;
}
