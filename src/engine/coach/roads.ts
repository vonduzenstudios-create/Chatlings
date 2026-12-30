import { CANYON_STAND, DOWN_FROM_CANYON, FROM_CANYON, UP_TO_CANYON } from '../canyon/road';
import { trackAt } from '../run/track';
import { GATE } from '../games/cookoff/kitchen';
import { FORECOURT, POOL, STAIRS } from '../skate/pool';
import { Curve, type CurvePoint, type Near } from '../sim/curve';
import { RAIL } from '../sim/rail';

/**
 * Where the buses go: from the bus station by the shore street to the event places out of town, and back. Every way
 * is one line from one stand to the other. Nothing in here depends on anything but the map, so every page can work out
 * by itself where a bus is.
 */

/** Places out of town with a stand for buses. */
export type BusStopId = 'splatter' | 'green' | 'deepend' | 'cookoff' | 'canyon';

type At = readonly [x: number, z: number, y?: number];

/** Buses stand nose to tail this many metres apart. */
export const PITCH = 10.4;
export const FLEET = 3;
/** Metres of a row of buses, from the first nose to the last tail. */
export const ROW = PITCH * FLEET;

/** The bus station: a lane beside the shore street. Buses always stand there facing west, with their doors to the pavement. */
export const STATION = { x: 36, z: 31.9, end: 36 + ROW };

/** The coast road, from the beach to the villages. People walk on it too. */
export const COAST_WEST = [[-76, 46.6], [-90, 46.2], [-103, 45.4], [-117, 43], [-131, 40.2], [-146, 39], [-161, 40.6], [-176, 41.2], [-191, 39], [-206, 36.6], [-222, 36.2]] as const;
export const COAST_EAST = [[86, 45.6], [94, 43], [101, 42.4], [109, 43], [121, 44.2], [136, 44.6], [151, 44.2], [166, 43.2], [181, 41], [196, 38.4], [211, 37.4], [226, 36.4]] as const;

const { z: LANE } = STATION;
/** Out of the bus station. */
const PULL_OUT: At[] = [[STATION.end + 4, LANE], [STATION.end - 12, LANE], [STATION.x + 8, LANE], [STATION.x - 1, LANE - 0.2]];
/** From the west: past the bus station, once round, and in from the other end. */
const TURN_IN: At[] = [[40, 27.2], [58, 27.3], [65, 26.6], [71, 24.3], [77, 23], [81.6, 27.4], [77, LANE], [70, LANE]];
const PARK: At[] = [[STATION.end - 6, LANE], [STATION.x + 10, LANE], [STATION.x - 0.01, LANE]];

/** Between the forge and the scrapyard, over the running track and the railway, and down to the coast road. */
const FORGE_LANE: At[] = [[-86, -2.6], [-100, -2.5], [-113, -2.5], [-128, -3], [-139, -4], [-150, -6], [-156, 2], [-157, 16], [-157, 28], [-162, 37]];
/** Past the watchtower, over the track and the railway, and down to the harbour. */
const HARBOUR_LANE: At[] = [[92, 17], [97, 17], [103, 17.8], [107.4, 22, 0.1], [110.8, 29, 0.3], [115.5, 38, 0.1]];
const reverse = <T>(list: readonly T[]) => [...list].reverse();

export interface BusStop {
  /** What is on the front of the buses, and on the sign at the stand. */
  name: string;
  out: Curve;
  back: Curve;
  /** The straight piece where they stand, from the first nose to the last tail. They may face either way. */
  stand: { x: number; z: number; end: number; /** How high it is, if not at the coast. */ y?: number };
  /** Points that people pass between the buses and the place itself, such as its gate. */
  way: { x: number; y: number; z: number }[];
  /** Ways that only the buses use, for whoever draws the roads. */
  roads: Curve[];
}

const curve = (...points: At[]) => new Curve(points.map(([x, z, y = 0]) => ({ x, y, z })));
/** A line that ends exactly where the first bus has its nose. */
const stop = (name: string, stand: BusStop['stand'], way: At[], { out, there, home }: { out: At[]; there: At[]; home: At[] }, roads: At[][]): BusStop => {
  const back = Math.sign(stand.end - stand.x), { z, y = 0 } = stand, row: At[] = [[stand.end + 2 * back, z, y], [(stand.end + stand.x) / 2, z, y]];
  return {
    name, stand, way: way.map(([x, z, y = 0]) => ({ x, y, z })),
    out: curve(...PULL_OUT, ...out, ...there, ...row, [stand.x, z, y]),
    back: curve([stand.end + 4 * back, z, y], [stand.end - 8 * back, z, y], [stand.x + 6 * back, z, y], [stand.x - 4 * back, z, y], ...home),
    roads: roads.map((r) => curve(...r)),
  };
};

const SPLATTER = { x: -317, z: 13.4, end: -317 + ROW }, GREEN = { x: 262, z: 8, end: 262 + ROW };
/** On the south side of Saltmere, facing east, with their doors to the pool. */
const DEEP_END = { x: -290, z: 43, end: -290 - ROW };
/** In front of the Gorgon's Kitchen, facing west, with their doors to its gate. */
const COOKOFF = { x: -449, z: 33, end: -449 + ROW };
const WEST_COAST = COAST_WEST.slice(7), EAST_COAST_ROAD = COAST_EAST.slice(4);
/** Through the town and along the coast to the west, and back. */
const OUT_WEST: At[] = [[27, 27.6], [18, 24.9], [2, 24.8], [-22, 24.8], [-42, 24.4], [-61, 19.8], [-70, 12.6], [-75, 3.4], [-79.6, -1.2], ...FORGE_LANE, ...WEST_COAST];
const HOME_FROM_WEST: At[] = [...reverse(WEST_COAST), ...reverse(FORGE_LANE), [-78, -0.6], [-73, 4.6], [-67.6, 14.4], [-60, 22.2], [-40, 27.2], [-22, 27.2], [2, 27.2], ...TURN_IN, ...PARK];
/** Round behind Saltmere, clockwise, and round Barleywick the other way about. */
const TO_SPLATTER: At[] = [[-232, 28], [-240, 16], [-251, 10.8], [-268, 10.6], [-280, 12.8]];
const FROM_SPLATTER: At[] = [[-329, 16], [-335.5, 25], [-333, 36], [-322, 42], [-300, 43], [-272, 43], [-250, 42.8], [-235, 39.4]];
/** On from Saltmere to the west, round, and back along the beach. */
const TO_COOKOFF: At[] = [[-329, 16], [-335.5, 24.5], [-343, 30.6], [-354, 32.6], [-380, 33], [-405, 33]];
const FROM_COOKOFF: At[] = [[-458, 32.8], [-464, 32.6], [-468.4, 37], [-464, 41.4], [-450, 41.4], [-420, 41.2], [-385, 41.4], [-350, 42], [-333, 42.8], [-316, 43]];
const TO_GREEN: At[] = [[238, 39.8], [250, 43], [275, 43.4], [291, 41], [301, 33], [303.5, 22], [300.5, 12]];
const FROM_GREEN: At[] = [[251, 8], [243, 9.4], [238.2, 16], [237.4, 26], [233.6, 34]];

export const BUS_STOPS: Record<BusStopId, BusStop> = {
  splatter: stop('The Paint Works', SPLATTER, [[-300, 4]], {
    out: OUT_WEST,
    there: TO_SPLATTER,
    home: [...FROM_SPLATTER, ...HOME_FROM_WEST],
  }, [[[-73, 1], [-79, -1.8], ...FORGE_LANE, WEST_COAST[0]], [WEST_COAST.at(-1)!, ...TO_SPLATTER, [SPLATTER.end, SPLATTER.z], [SPLATTER.x, SPLATTER.z], ...FROM_SPLATTER, WEST_COAST.at(-1)!]]),
  // The same loop round Saltmere, but they stop on the other side of it.
  deepend: stop('the Deep End', DEEP_END, [[POOL.x, STAIRS.foot - 1.6, FORECOURT.y]], {
    out: OUT_WEST,
    there: [...TO_SPLATTER, [SPLATTER.end, SPLATTER.z], [SPLATTER.x, SPLATTER.z], [-329, 16], [-335.5, 25], [-333.5, 35]],
    home: [[-272, 43], [-250, 42.8], [-235, 39.4], ...HOME_FROM_WEST],
  }, []),
  // Past the Paint Works, and on to the end of the road.
  cookoff: stop('The Gorgon\u2019s Kitchen', COOKOFF, [[GATE.x, GATE.z]], {
    out: OUT_WEST,
    there: [...TO_SPLATTER, [SPLATTER.end, SPLATTER.z], [SPLATTER.x, SPLATTER.z], ...TO_COOKOFF],
    home: [...FROM_COOKOFF, [-300, 43], [-272, 43], [-250, 42.8], [-235, 39.4], ...HOME_FROM_WEST],
  }, [[[SPLATTER.x, SPLATTER.z], ...TO_COOKOFF, [COOKOFF.end, COOKOFF.z], [COOKOFF.x, COOKOFF.z], ...FROM_COOKOFF, [-300, 43]]]),
  // Past the kitchen and on to the west, up into the mountains, and once round in front of the arch.
  canyon: stop('So Long Canyon', { x: CANYON_STAND.x, z: CANYON_STAND.z, end: CANYON_STAND.x + ROW, y: CANYON_STAND.y }, [], {
    out: OUT_WEST,
    there: [...TO_SPLATTER, [SPLATTER.end, SPLATTER.z], [SPLATTER.x, SPLATTER.z], ...TO_COOKOFF, [COOKOFF.end, COOKOFF.z], [COOKOFF.x, COOKOFF.z], ...UP_TO_CANYON],
    home: [...FROM_CANYON, ...DOWN_FROM_CANYON, ...FROM_COOKOFF.slice(4), [-300, 43], [-272, 43], [-250, 42.8], [-235, 39.4], ...HOME_FROM_WEST],
  }, [[...UP_TO_CANYON, [CANYON_STAND.x, CANYON_STAND.z, CANYON_STAND.y], ...FROM_CANYON], [...DOWN_FROM_CANYON.slice(-4), FROM_COOKOFF[4]]]),
  green: stop('Gramophone Green', GREEN, [], {
    out: [[29.4, 30], [25, 25], [23, 17], [23, 8], [25, 2.2], [31, -0.1], [37, 0], [51, 0.2], [66, -2.2], [75, -0.8], [81.4, 2.2], [84.4, 9.4], [87, 15.2], ...HARBOUR_LANE, ...EAST_COAST_ROAD],
    there: TO_GREEN,
    home: [...FROM_GREEN, ...reverse(EAST_COAST_ROAD.slice(0, -1)), ...reverse(HARBOUR_LANE), [86.6, 17.8], [82.6, 22.6], [77.6, 29], [70, LANE], ...PARK],
  }, [[[85.4, 15.4], ...HARBOUR_LANE, EAST_COAST_ROAD[0]], [EAST_COAST_ROAD.at(-1)!, ...TO_GREEN, [GREEN.end, GREEN.z], [GREEN.x, GREEN.z], ...FROM_GREEN, EAST_COAST_ROAD.at(-2)!]]),
};

/** The lane at the station and the loop at its end, for whoever draws them. */
export const STATION_LANE = [curve(...PULL_OUT, [27, 27.6]), curve(...TURN_IN.slice(2))];
/** Every road out of town that buses use, the coast road included. */
export const BUS_ROADS: Curve[] = [...Object.values(BUS_STOPS).flatMap((s) => s.roads), curve(...WEST_COAST), curve(...EAST_COAST_ROAD)];
/** Half the width of a road out of town. */
export const ROADSIDE = 2.6;

/** The nearest point of a road out of town, or null. */
export function busRoadAt(x: number, z: number, within: number): Near | null {
  let best: Near | null = null;
  for (const road of BUS_ROADS) {
    const near: Near | null = road.nearest(x, z, best ? (best as Near).d : within);
    if (near) best = near;
  }
  return best;
}

// --- Where they cross the railway and the running track -----------------------

export interface BusCrossing { /** Metres along the way. */ s: number; /** Metres along the railway, or along the running track. */ at: number }

/** The points where a way crosses something, which `beside` says how far to the side of us it is, and where along it. */
function crossings(way: Curve, beside: (p: CurvePoint) => { d: number; s: number } | null): BusCrossing[] {
  const found: BusCrossing[] = [];
  let before: number | null = null;
  for (const p of way.points) {
    const near = beside(p);
    if (near && before !== null && Math.sign(near.d) !== Math.sign(before)) found.push({ s: p.s, at: near.s });
    before = near && near.d;
  }
  return found;
}
export const railCrossings = (way: Curve) => crossings(way, ({ x, z }) => { const n = RAIL.nearest(x, z, 6); return n && { d: n.d * n.side, s: n.s }; });
export const trackCrossings = (way: Curve) => crossings(way, ({ x, z }) => { const n = trackAt(x, z, 6); return n && { d: n.u, s: n.s }; });
