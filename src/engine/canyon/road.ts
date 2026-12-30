import { Curve } from '../sim/curve';

/** The road up to So Long Canyon, for the buses. It leaves the coast behind the Gorgon's Kitchen and climbs up to the table land. */

type At = readonly [x: number, z: number, y?: number];

const TOP = 64;
/** Where the buses stand, nose to tail, facing the arch. */
export const CANYON_STAND = { x: -717, z: -66, y: TOP };
/** West along the coast past the Gorgon's Kitchen, in the lane that its buses leave free, and up the ridge to the stand. */
export const PAST_KITCHEN: At[] = [[-343, 31.5], [-352, 37], [-366, 40.4], [-385, 41.4], [-420, 41.2], [-450, 41.4]];
export const UP_TO_CANYON: At[] = [[-464, 40, 0], [-480, 37, 3], [-505, 32, 9.4], [-532, 26, 16.2], [-560, 19, 23.2], [-588, 10, 30.4], [-614, -2, 37.4], [-634, -16, 43.4], [-650, -31, 49], [-661, -45, 53.6], [-668, -56, 57.6], [-675, -63.4, 60.8], [-684, -66, TOP], [-688, -66, TOP]];
/** Round in front of the arch, and back to the way they came up. */
export const FROM_CANYON: At[] = [[-725, -64, TOP], [-728.5, -56, TOP], [-724, -48, TOP], [-713, -45, TOP], [-700, -45, 63.4], [-688, -43, 60.8], [-675, -36, 55.4], [-664, -27, 51.6], [-652, -17, 47.6]];
export const CANYON_ROAD = new Curve([PAST_KITCHEN.at(-1)!, ...UP_TO_CANYON].map(([x, z, y = 0]) => ({ x, y, z })));
