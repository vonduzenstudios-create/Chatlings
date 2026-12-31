import type { Landscape } from '../../shared';
import { type RegionId, regionOf, SETTLEMENTS, toFresh } from './country';
import { offCoast, sandAt } from './coast';
import { roadAt } from './countryRoads';
import { crownAt } from './crown';
import { noise } from './land';

/**
 * What kind of country each spot of the mainland is. The magic creatures live wherever their landscape is, so this file is all that they
 * know about the map: see places/mobHomes.ts. Whoever changes the land changes what is in here, and the creatures move by themselves.
 */

/** The town with its gardens, its forest and its stadium. The country begins outside it. */
const TOWN = { x0: -165, x1: 150, z0: -165, z1: 60 };
export const inTown = (x: number, z: number) => x > TOWN.x0 && x < TOWN.x1 && z > TOWN.z0 && z < TOWN.z1;

/** What each region is for the creatures, and what people call it. Reads after "in". */
const LANDS: Record<RegionId, readonly [Landscape, string]> = {
  forest: ['forest', 'the Great Forest'], pines: ['forest', 'the pine woods'], birches: ['forest', 'the Birch Hills'], mountains: ['mountains', 'the mountains'], snow: ['snow', 'the Snowfields'], redrock: ['redrock', 'the Red Lands'],
  dunes: ['sand', 'the Dunes'], marsh: ['marsh', 'the Marsh'], moor: ['moor', 'the Moors'], storm: ['moor', 'the hills of Storm Cape'], fields: ['fields', 'the fields'], steppe: ['meadow', 'the Steppe'], pastures: ['meadow', 'the High Pastures'], meadow: ['meadow', 'the meadows'],
};

/** How thick the woods are here: above 0.05 trees stand close together. */
export const woodsAt = (x: number, z: number) => noise(x * 0.62 + 30, z * 0.62) + 0.35 * noise(x * 2.3, z * 2.3 + 9);

/** The small town, hamlet or farm whose houses stand here, or this close by. */
export const settlementAt = (x: number, z: number, room = 0) => SETTLEMENTS.find((s) => Math.hypot(s.x - x, s.z - z) < s.r + room) ?? null;

/** The landscape of a spot on the mainland. Null in the sea, on a cliff over it, and in any town. */
export function landscapeAt(x: number, z: number): Landscape | null {
  const off = offCoast(x, z);
  if (off > -6 || inTown(x, z) || settlementAt(x, z, 25)) return null;
  if (sandAt(x, z) > 0.6 && off > -60 && toFresh(x, z) > 100) return 'sand';
  if (off > -14) return null;
  if (crownAt(x, z)) return 'snow';
  return LANDS[regionOf(x, z)][0];
}

/** What people call the country round a spot. Reads after "in". */
export const regionAt = (x: number, z: number): string => LANDS[regionOf(x, z)][1];

/** Where somebody is out in the country, by its name. */
export function countryName(x: number, z: number): string {
  const home = settlementAt(x, z, 20);
  if (home) return home.name ?? 'A lonely farm';
  const region = regionAt(x, z);
  return roadAt(x, z, 5) ? `The road through ${region}` : region[0].toUpperCase() + region.slice(1);
}
