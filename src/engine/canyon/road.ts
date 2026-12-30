import { Curve } from '../sim/curve';

/** The road up to So Long Canyon, for the buses. It leaves the coast behind the Gorgon's Kitchen and climbs up to the table land. */

type At = readonly [x: number, z: number, y?: number];

const TOP = 64;
/** Where the buses stand, nose to tail, facing the arch. */
export const CANYON_STAND = { x: -717, z: -66, y: TOP };
/** On from the stand of the Gorgon's Kitchen, where its own buses turn back, and up the ridge to the stand. */
export const UP_TO_CANYON: At[] = [[-458, 32.8, 0], [-470, 32.6, 0], [-481, 32.4, 1.6], [-505, 30.6, 8], [-532, 25.6, 15.4], [-560, 19, 23], [-588, 10, 30.4], [-614, -2, 37.4], [-634, -16, 43.4], [-650, -31, 49], [-661, -45, 53.6], [-668, -56, 57.6], [-675, -63.4, 60.8], [-684, -66, TOP], [-688, -66, TOP]];
/** Round in front of the arch, and back to the way they came up. */
export const FROM_CANYON: At[] = [[-725, -64, TOP], [-728.5, -56, TOP], [-724, -48, TOP], [-713, -45, TOP], [-700, -45, 63.4], [-688, -43, 60.8], [-675, -36, 55.4], [-664, -27, 51.6], [-652, -17, 47.6]];
/** The same road down, and then into the lane along the beach. */
export const DOWN_FROM_CANYON: At[] = [...UP_TO_CANYON.slice(3, 9).reverse(), [-486, 33.4, 2.8], [-470, 38.4, 0], [-460, 41, 0]];
export const CANYON_ROAD = new Curve(UP_TO_CANYON.map(([x, z, y = 0]) => ({ x, y, z })));
