import { SKY_RAY } from '../../models/catalogue';
import { ICE_LAKE, ROYALE } from '../arena/royale/land';

/** Where sky rays lie down. In a file of their own, because the land goes by them. */

export type RayStop = 'roost' | 'lake' | 'forsnow' | 'snow' | 'forred' | 'red' | 'fordunes' | 'dunes';
export interface Nest { x: number; z: number; y: number; /** Their nose points the way they leave: 1 is to the east. */ way: 1 | -1; /** People wait on this side of it: 1 is the south. */ side: 1 | -1 }

/** The one at the edge of town, for Last Laugh Island, and the three on the ray meadow north of it, for the wild country on the mainland. */
export const NESTS: Record<RayStop, Nest> = {
  roost: { x: 68, z: -165, y: SKY_RAY.grounds.roost, way: 1, side: 1 }, lake: { x: ROYALE.x + ICE_LAKE.x, z: ROYALE.z + ICE_LAKE.z, y: ICE_LAKE.y, way: -1, side: 1 },
  forsnow: { x: 95, z: -368, y: 10, way: 1, side: 1 }, snow: { x: 1625, z: -3725, y: 9.7, way: 1, side: 1 },
  forred: { x: 95, z: -318, y: 10, way: -1, side: 1 }, red: { x: -5100, z: -1600, y: 1.2, way: -1, side: -1 },
  fordunes: { x: 95, z: -268, y: 10, way: -1, side: 1 }, dunes: { x: -4275, z: 825, y: 7.5, way: -1, side: 1 },
};
/** Those out in the country, with level ground of their own. */
export const FIELDS = Object.values(NESTS).slice(2);
/** Whether somewhere has to stay free for a ray to lie down. */
export const onNest = (x: number, z: number, room = 0) => FIELDS.some((n) => Math.abs(n.x - x) < 24 + room && z - n.z > -(n.side < 0 ? 23 : 17) - room && z - n.z < (n.side > 0 ? 23 : 17) + room);
