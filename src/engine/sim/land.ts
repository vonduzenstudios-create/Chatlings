import { GROUNDS } from '../arena/venues';
import { banked } from '../bridges/plan';
import { CANYON, canyonHeight, onArch } from '../canyon/land';
import { isBeyond, landAt } from '../explore/continents';
import { TRACK, VERGE } from '../run/track';
import { farHeight } from '../sea/charts';
import { inWilds, wildsHeight } from '../wilds/land';
import { bareGround, DEEP, GRASS, lerp, noise, outside, smooth, STADIUM } from './bareLand';
import { offCoast, SHORE_Z } from './coast';
import { RAIL } from './rail';
import { roadAt, ROADSIDE } from './countryRoads';

/** The lie of the land. No three.js in here: people stand on it, and the pictures are drawn from it. */

export { lerp, noise, SHORE_Z, smooth };

export function groundHeight(x: number, z: number): number {
  // New continents, and the deep sea between them and home.
  if (isBeyond(x, z)) return landAt(x, z)?.heightAt(x, z) ?? -9;
  if (inWilds(x, z)) return Math.max(-9, wildsHeight(x, z));
  for (const g of GROUNDS) {
    const isle = g.heightAt(x, z);
    if (isle > -4) return isle;
  }
  const far = farHeight(x, z);
  if (far > -4) return far;
  return banked(x, z, mainland(x, z));
}

/** The same for something in the air, which can also be under the arch of So Long Canyon. */
export const groundBelow = (x: number, y: number, z: number) => (onArch(x, z) && y < CANYON.top - 6 ? canyonHeight(x, z, -4) : groundHeight(x, z));

/** The land beside a road or the railway: `h` without it, `made` with it. Over a river it is on a bridge, and nothing fills up the water. */
const bank = (h: number, made: number, { x, z }: { x: number; z: number }) => (made <= h ? made : lerp(made, h, smooth(-11, -7, offCoast(x, z))));

function mainland(x: number, z: number): number {
  let h = bareGround(x, z);
  if (onArch(x, z) || h <= DEEP) return h;
  // The running track is level all the way round.
  const track = TRACK.nearest(x, z, 15);
  if (track) h = lerp(GRASS, h, smooth(VERGE, 15, track.d));
  // So are the country roads, but where they cross a river on a bridge the banks stay as they are.
  const road = roadAt(x, z, 14);
  if (road) h = bank(h, lerp(road.y + GRASS, h, smooth(ROADSIDE + 1.4, 14, road.d)), road);
  // The railway keeps an even slope, so the land comes up or down to meet it.
  const rail = RAIL.nearest(x, z, 17);
  if (rail) h = bank(h, lerp(rail.y + GRASS, h, smooth(3.4, 17, rail.d)), rail);
  // Where it climbs beside the running track, that stays level all the same.
  if (rail && track && rail.y > 0.2) h = lerp(GRASS, h, smooth(VERGE, 10, track.d));
  // It passes close to the stadium, which has to stay level right up to its corner.
  if (rail && x > 85 && x < 127) h = lerp(GRASS, h, smooth(0, 5, outside(STADIUM, x, z)));
  return h;
}
