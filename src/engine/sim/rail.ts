import { Curve } from './curve';
import { RAIL_WAY } from './ways';

/**
 * The railway: one loop round the middle of the continent. From the town it goes east to Barleywick, up to the mountain station, through the Great
 * Forest and past Haybury to the Deep End in the far south-west, and home through the marsh and by Saltmere. scripts/plan-ways.ts lays it over the hills.
 */
export { BARLEYWICK_RAIL_Z, DEEPEND_RAIL_Z, MOUNTAIN_RAIL_Z, MOUNTAIN_Y, RAIL_Z, SALTMERE_RAIL_Z } from './railMarks';
export const RAIL = new Curve(RAIL_WAY.map(([x, z, y]) => ({ x, y, z })), true);
