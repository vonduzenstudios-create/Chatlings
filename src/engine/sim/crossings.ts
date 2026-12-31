import { BUS_ROADS } from '../coach/roads';
import { HILL_LINE } from '../bridges/ways';
import { RAILWAY } from '../run/track';
import { HOMEWARD_LINE } from './cheesePath';
import type { Curve } from './curve';
import { RAIL } from './rail';

/**
 * Where people cross the railway outside the streets: with the running track, on the country roads and on the footpaths from Cheese
 * Mountain and to the bridge to the Wilds. Everybody waits there when a train is coming. The streets have crossings of their own, see streets.ts.
 */
export interface LevelCrossing { x: number; z: number; /** Metres along the railway. */ rail: number }

export const LEVEL_CROSSINGS: readonly LevelCrossing[] = (() => {
  const all: LevelCrossing[] = [...RAILWAY];
  const add = (way: Curve) => {
    for (let s = 0; s <= way.length; s += 0.5) {
      const { x, y, z } = way.at(s), rail = RAIL.nearest(x, z, 0.6);
      if (rail && Math.abs(RAIL.at(rail.s).y - y) < 3 && all.every((o) => Math.hypot(o.x - x, o.z - z) > 9)) all.push({ x, z, rail: rail.s });
    }
  };
  add(HOMEWARD_LINE);
  add(HILL_LINE);
  for (const road of BUS_ROADS) add(road);
  return all;
})();
