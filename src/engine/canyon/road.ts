import { sheet } from '../sim/atlas';
import { Curve } from '../sim/curve';

/** The road up to So Long Canyon, for the buses. It leaves the low land a good way past the Gorgon's Kitchen and climbs up to the table land. */

type At = readonly [x: number, z: number, y?: number];

const TOP = 64, ON = sheet('canyon');
/** Where the buses stand, nose to tail, facing the arch. */
export const CANYON_STAND = { x: ON.x(-717), z: ON.z(-66), y: TOP };
/** From the end of the road in the plain, up the ridge to the stand. */
export const UP_TO_CANYON: At[] = ON.line<At>([[-470, 32.6, 0], [-481, 32.4, 1.6], [-505, 30.6, 8], [-532, 25.6, 15.4], [-560, 19, 23], [-588, 10, 30.4], [-614, -2, 37.4], [-634, -16, 43.4], [-650, -31, 49], [-661, -45, 53.6], [-668, -56, 57.6], [-675, -63.4, 60.8], [-684, -66, TOP], [-688, -66, TOP]]);
/** Round in front of the arch, and back to the way they came up. */
export const FROM_CANYON: At[] = ON.line<At>([[-725, -64, TOP], [-728.5, -56, TOP], [-724, -48, TOP], [-713, -45, TOP], [-700, -45, 63.4], [-688, -43, 60.8], [-675, -36, 55.4], [-664, -27, 51.6], [-652, -17, 47.6]]);
/** The same road down. */
export const DOWN_FROM_CANYON: At[] = [...UP_TO_CANYON.slice(0, 8)].reverse();
export const CANYON_ROAD = new Curve(UP_TO_CANYON.map(([x, z, y = 0]) => ({ x, y, z })));
