import { Curve } from './curve';

/**
 * The railway: one loop round most of the island. From the town it goes east to Barleywick, up to the mountain station, back down behind
 * the forest, past Cheese Mountain and the Paint Works to the Deep End, and home by Saltmere.
 */

export const RAIL_Z = 35.5;
/** The height of the mountain station and the mine. */
export const MOUNTAIN_Y = 22;
export const MOUNTAIN_RAIL_Z = -290;
/** Where the line runs straight past the platforms of the other stations. */
export const SALTMERE_RAIL_Z = 48, BARLEYWICK_RAIL_Z = -20, DEEPEND_RAIL_Z = 194;

const P = (x: number, z: number, y = 0) => ({ x, y, z }), M = MOUNTAIN_RAIL_Z, B = BARLEYWICK_RAIL_Z, D = DEEPEND_RAIL_Z, S = SALTMERE_RAIL_Z;

/** It starts west of town and runs east through the station. Past each platform it is straight, which takes one more point at both ends. */
export const RAIL = new Curve([
  P(-94, RAIL_Z), P(-60, RAIL_Z), P(-20, RAIL_Z), P(20, RAIL_Z), P(60, RAIL_Z), P(84, RAIL_Z), P(106, 31), P(150, 18), P(210, 6), P(262, -20), P(300, -64), P(336, -112), P(384, -140), P(432, -138), P(470, -116), P(496, -80), P(520, -44),
  // Barleywick, and up into the mountains.
  P(546, B), P(561, B), P(572, B), P(599, B), P(613, B), P(640, -31, 1), P(666, -60, 3), P(690, -104, 5.4), P(704, -156, 8), P(690, -214, 11), P(650, -262, 14), P(590, -286, 17), P(520, -292, 20), P(470, M, 21.6), P(428, M, MOUNTAIN_Y),
  P(368, M, MOUNTAIN_Y), P(351, M, MOUNTAIN_Y), P(340, M, MOUNTAIN_Y), P(313, M, MOUNTAIN_Y), P(299, M, MOUNTAIN_Y), P(262, -284, 20.4), P(220, -264, 17), P(160, -234, 12), P(90, -206, 6.6), P(30, -190, 2.6), P(-30, -184, 0.6), P(-80, -185), P(-126, -202), P(-170, -227), P(-215, -249),
  // Below Cheese Mountain to the far west, round by the south to the Deep End, and home.
  P(-270, -273), P(-330, -302), P(-400, -338), P(-480, -384), P(-560, -410), P(-650, -424), P(-740, -430), P(-830, -428), P(-920, -410), P(-1000, -366), P(-1050, -300), P(-1070, -220), P(-1080, -130), P(-1110, -40), P(-1180, 30),
  P(-1260, 84), P(-1302, 134), P(-1290, 178), P(-1240, D), P(-1211, D), P(-1200, D), P(-1173, D), P(-1159, D), P(-1110, 184), P(-1060, 150), P(-1024, 90), P(-1004, 20), P(-984, -50), P(-940, -104), P(-880, -124), P(-800, -128), P(-720, -122), P(-660, -90),
  P(-626, -40), P(-600, 2), P(-560, 36), P(-515, S), P(-498, S), P(-487, S), P(-460, S), P(-446, S), P(-414, 31), P(-380, 6), P(-330, -16), P(-280, -38), P(-235, -58), P(-200, -66), P(-172, -58), P(-156, -38), P(-148, -14), P(-141, 6), P(-122, 29),
], true);
