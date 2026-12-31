/** The heights and places along the railway that other places are built by. In a file of their own, because the railway itself goes by the land. */

export const RAIL_Z = 35.5;
/** The height of the mountain station and the mine. */
export const MOUNTAIN_Y = 22;
export const MOUNTAIN_RAIL_Z = -1624;
/** Where the line runs straight past the platforms of the other stations. */
export const SALTMERE_RAIL_Z = 261, BARLEYWICK_RAIL_Z = 83, DEEPEND_RAIL_Z = 1400;
/** The stations out in the country: the middle of the platform along x, the line, and how high it lies. */
export const STATIONS: readonly (readonly [x: number, z: number, y: number])[] = [[1920, BARLEYWICK_RAIL_Z, 0], [760, MOUNTAIN_RAIL_Z, MOUNTAIN_Y], [-4270, DEEPEND_RAIL_Z, 0], [-1960, SALTMERE_RAIL_Z, 0]];
