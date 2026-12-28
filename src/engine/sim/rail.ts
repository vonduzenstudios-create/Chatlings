import { Curve } from './curve';

/** The railway: a loop round the town, up to the mountain station and back down behind the forest. */

export const RAIL_Z = 35.5;
/** The height of the mountain station and the mine. */
export const MOUNTAIN_Y = 22;
export const MOUNTAIN_RAIL_Z = -160;

const P = (x: number, z: number, y = 0) => ({ x, y, z });

/** It starts west of town and runs east through the station. */
export const RAIL = new Curve([
  P(-94, RAIL_Z), P(-60, RAIL_Z), P(-20, RAIL_Z), P(20, RAIL_Z), P(60, RAIL_Z), P(84, RAIL_Z), P(106, 31), P(132, 13, 2.6), P(147, -14, 5.4), P(151, -46, 8.4),
  P(157, -78, 11.6), P(155, -108, 14.8), P(143, -134, 18), P(124, -153, 21), P(108, MOUNTAIN_RAIL_Z, MOUNTAIN_Y), P(80, MOUNTAIN_RAIL_Z, MOUNTAIN_Y),
  P(48, MOUNTAIN_RAIL_Z, MOUNTAIN_Y), P(22, -163, 20.4), P(-8, -169, 17.8), P(-42, -166, 14.8), P(-76, -168, 11.8), P(-108, -154, 8.6), P(-130, -128, 5.6),
  P(-141, -96, 2.8), P(-153, -62, 0.8), P(-150, -26), P(-141, 6), P(-122, 29),
], true);
