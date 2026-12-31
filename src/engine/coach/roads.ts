import { CANYON_STAND, DOWN_FROM_CANYON, FROM_CANYON, UP_TO_CANYON } from '../canyon/road';
import { trackAt } from '../run/track';
import { GATE } from '../games/cookoff/kitchen';
import { FORECOURT, POOL, STAIRS } from '../skate/pool';
import { sheet as sheetOf } from '../sim/atlas';
import { CROW_FIELD } from '../sim/crowField';
import { inWorld } from '../games/gauntlet/course';
import { Curve, type CurvePoint, type Near } from '../sim/curve';
import { RAIL } from '../sim/rail';

/**
 * Where the buses go: from the bus station by the shore street to the event places out of town, and back. Every way
 * is one line from one stand to the other. Nothing in here depends on anything but the map, so every page can work out
 * by itself where a bus is.
 */

const START_LINE = inWorld(0, 0);

/** Places out of town with a stand for buses. */
export type BusStopId = 'crowfield' | 'gauntlet' | 'splatter' | 'green' | 'deepend' | 'cookoff' | 'canyon';

type At = readonly [x: number, z: number, y?: number];

/** Buses stand nose to tail this many metres apart. */
export const PITCH = 10.4;
export const FLEET = 3;
/** Metres of a row of buses, from the first nose to the last tail. */
export const ROW = PITCH * FLEET;

/** The bus station: a lane beside the shore street. Buses always stand there facing west, with their doors to the pavement. */
export const STATION = { x: 36, z: 31.9, end: 36 + ROW };

/** The road to the west, from the end of the beach past Saltmere, Wallop Bay and the Deep End to the foot of So Long Canyon. People walk on it too. */
export const WEST_ROAD: readonly At[] = [
  [-162, 37], [-176, 41.2], [-205, 44], [-235, 38], [-262, 28], [-300, 28], [-345, 30], [-385, 34], [-410, 44], [-431, 60], [-447, 80], [-460, 98], [-474, 108], [-490, 111], [-525, 104], [-560, 88], [-592, 62], [-622, 30],
  [-646, -10], [-672, -56], [-716, -84], [-760, -92], [-800, -92], [-850, -92], [-900, -88], [-944, -68], [-968, -20], [-982, 40], [-1000, 110], [-1036, 176], [-1090, 208], [-1140, 211], [-1180, 211], [-1240, 211], [-1290, 210],
  [-1360, 190], [-1420, 170], [-1480, 160], [-1540, 164], [-1600, 168], [-1665, 168], [-1730, 160], [-1780, 130], [-1820, 84], [-1850, 20], [-1876, -50], [-1900, -120], [-1922, -180], [-1938, -216],
];
/** The road to the east, from the trade post past the harbour and Barleywick to Gramophone Green. */
export const EAST_ROAD: readonly At[] = [
  [115.5, 38], [130, 46], [150, 54], [178, 60.5], [222, 60], [246, 54], [272, 40], [296, 10], [312, -40], [332, -84], [366, -114], [404, -126], [442, -118], [474, -90], [494, -44], [504, 0], [520, 34], [552, 40], [596, 34], [634, 10], [664, -30],
  [700, -76], [744, -94], [790, -86],
];
/** On foot, from either end of the beach to where those begin. */
export const TO_WEST_ROAD = [[-76, 46.6], [-90, 46.2], [-103, 45.4], [-117, 43], [-131, 40.2], [-146, 39]] as const;
export const TO_EAST_ROAD = [[86, 45.6], [94, 43], [101, 42.4], [109, 43]] as const;

const { z: LANE } = STATION;
/** Out of the bus station. */
const PULL_OUT: At[] = [[STATION.end + 4, LANE], [STATION.end - 12, LANE], [STATION.x + 8, LANE], [STATION.x - 1, LANE - 0.2]];
/** From the west: past the bus station, once round, and in from the other end. */
const TURN_IN: At[] = [[40, 27.2], [58, 27.3], [65, 26.6], [71, 24.3], [77, 23], [81.6, 27.4], [77, LANE], [70, LANE]];
const PARK: At[] = [[STATION.end - 6, LANE], [STATION.x + 10, LANE], [STATION.x - 0.01, LANE]];

/** Between the forge and the scrapyard, over the running track and the railway, and down to where the road to the west begins. */
const FORGE_LANE: At[] = [[-86, -2.6], [-100, -2.5], [-113, -2.5], [-128, -3], [-139, -4], [-150, -6], [-156, 2], [-157, 16], [-157, 28]];
/** Past the watchtower, over the track and the railway, and down to the harbour. */
const HARBOUR_LANE: At[] = [[92, 17], [97, 17], [103, 17.8], [107.4, 22, 0.1], [110.8, 29, 0.3]];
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

/** The piece of a road from one of its points to another, both included, in the order in which they are given. */
const from = (road: readonly At[], a: At, b?: At): At[] => {
  const at = (p: At) => road.findIndex(([x, z]) => x === p[0] && z === p[1]), i = at(a), j = b ? at(b) : road.length - 1;
  if (i < 0 || j < 0) throw new Error(`No such point on the road: ${a}, ${b}`);
  return i <= j ? road.slice(i, j + 1) : reverse(road.slice(j, i + 1));
};
const west = (a: At, b?: At) => from(WEST_ROAD, a, b), east = (a: At, b?: At) => from(EAST_ROAD, a, b);
const [WEST_END] = WEST_ROAD, [EAST_END] = EAST_ROAD;

/** Through the town and out to the road in the west, and back. */
const OUT_WEST: At[] = [[27, 27.6], [18, 24.9], [2, 24.8], [-22, 24.8], [-42, 24.4], [-61, 19.8], [-70, 12.6], [-75, 3.4], [-79.6, -1.2], ...FORGE_LANE];
const HOME_FROM_WEST: At[] = [...reverse(FORGE_LANE), [-78, -0.6], [-73, 4.6], [-67.6, 14.4], [-60, 22.2], [-40, 27.2], [-22, 27.2], [2, 27.2], ...TURN_IN, ...PARK];
const OUT_EAST: At[] = [[29.4, 30], [25, 25], [23, 17], [23, 8], [25, 2.2], [31, -0.1], [37, 0], [51, 0.2], [66, -2.2], [75, -0.8], [81.4, 2.2], [84.4, 9.4], [87, 15.2], ...HARBOUR_LANE];
const HOME_FROM_EAST: At[] = [...reverse(HARBOUR_LANE), [86.6, 17.8], [82.6, 22.6], [77.6, 29], [70, LANE], ...PARK];

/** All buses have their doors on the right, so they stand with that side to the place itself. */
const facing = (sheet: ReturnType<typeof sheetOf>, x: number, z: number, way: 1 | -1) => ({ x: sheet.x(x), z: sheet.z(z), end: sheet.x(x) + way * ROW });
const KITCHEN_ON = sheetOf('gorgon'), PAINT_ON = sheetOf('paintworks');
/** In front of the cathedral, at the end of a road of its own, and in front of the beach at Wallop Bay. */
const CROWFIELD = { x: CROW_FIELD.x - 15, z: CROW_FIELD.z + 48, end: CROW_FIELD.x - 15 + ROW }, GAUNTLET = { x: START_LINE.x + 15, z: START_LINE.z - 55, end: START_LINE.x + 15 - ROW };
const SPLATTER = facing(PAINT_ON, -317, 13.4, 1), GREEN = facing(sheetOf('gramophone'), 262, 8, 1);
/** Facing east, with their doors to the pool in the south. */
const DEEP_END = facing(sheetOf('deepend'), -290, 43, -1);
/** In front of the Gorgon's Kitchen, with their doors to its gate. */
const COOKOFF = facing(KITCHEN_ON, -449, 33, 1);

const TO_CROWFIELD: At[] = [[-616, 12], [-607, -8], [-597, -60], [-582, -110], [-568, -150], [-567, -168], [-574, -177]], FROM_CROWFIELD: At[] = [[-625, -175], [-630, -165], [-624, -154], [-608, -140], [-594, -126], [-586, -110]];
/** Past it, once round, and in from the other side, because the beach is in the south. */
const TO_GAUNTLET: At[] = [[-822, -94.4], [-838, -99.4], [-849, -97.6], [-853, -90.4], [-847, -83.6], [-836, GAUNTLET.z]], FROM_GAUNTLET: At[] = [[-778, -84.4]];
const TO_SPLATTER: At[] = [[-918, -100], [-960, -130], [-1020, -160], [-1080, -176], [-1140, -200], [-1190, -236], [-1206, -250], [-1216, -255.6]];
const FROM_SPLATTER: At[] = [[-1268, -255], [-1277, -248], [-1276, -238], [-1264, -232.6], [-1240, -232], [-1212, -232]];
/** Past it, once round, and in from the other side. */
const TO_DEEP_END: At[] = [[-1290, 211], [-1303, 214], [-1309, 222], [-1303, 230.6], [-1290, 230.6], [-1270, 222], [-1250, 215.6], [-1225, 213.4], [-1204, 213]];
const FROM_COOKOFF: At[] = [[-1674, 167.8], [-1680, 167.6], [-1684.4, 172], [-1680, 176.4], [-1666, 176.4], [-1636, 176.2], [-1601, 176], [-1566, 170]];
const TO_GREEN: At[] = [[820, -70], [840, -58], [866, -52.6], [896, -52.6], [909, -54], [914, -59.6], [909, -65.4]], FROM_GREEN: At[] = [[856, -66], [846, -67.4], [820, -76]];
const STAND = (s: { x: number; z: number; end: number }): At[] => [[s.end, s.z], [s.x, s.z]];

export const BUS_STOPS: Record<BusStopId, BusStop> = {
  crowfield: stop('the Harvest Cathedral', CROWFIELD, [[CROW_FIELD.x, CROW_FIELD.z + 38]], {
    out: [...OUT_WEST, ...west(WEST_END, [-592, 62])],
    there: TO_CROWFIELD,
    home: [...FROM_CROWFIELD, ...reverse(TO_CROWFIELD.slice(0, 3)), ...west([-592, 62], WEST_END), ...HOME_FROM_WEST],
  }, [[[-592, 62], ...TO_CROWFIELD, ...STAND(CROWFIELD), ...FROM_CROWFIELD, TO_CROWFIELD[2]]]),
  gauntlet: stop('Wallop Bay', GAUNTLET, [[START_LINE.x, START_LINE.z - 27.6]], {
    out: [...OUT_WEST, ...west(WEST_END, [-800, -92])],
    there: TO_GAUNTLET,
    home: [...FROM_GAUNTLET, ...west([-760, -92], WEST_END), ...HOME_FROM_WEST],
  }, [[[-800, -92], ...TO_GAUNTLET, ...STAND(GAUNTLET), ...FROM_GAUNTLET, [-760, -92]]]),
  splatter: stop('The Paint Works', SPLATTER, [[PAINT_ON.x(-300), PAINT_ON.z(4)]], {
    out: [...OUT_WEST, ...west(WEST_END, [-900, -88])],
    there: TO_SPLATTER,
    home: [...FROM_SPLATTER, ...reverse(TO_SPLATTER.slice(0, -2)), ...west([-900, -88], WEST_END), ...HOME_FROM_WEST],
  }, [[[-900, -88], ...TO_SPLATTER, ...STAND(SPLATTER), ...FROM_SPLATTER, TO_SPLATTER.at(-3)!]]),
  deepend: stop('the Deep End', DEEP_END, [[POOL.x, STAIRS.foot - 1.6, FORECOURT.y]], {
    out: [...OUT_WEST, ...west(WEST_END, [-1240, 211])],
    there: TO_DEEP_END,
    home: [[-1140, 211.6], ...west([-1090, 208], WEST_END), ...HOME_FROM_WEST],
  }, [[...TO_DEEP_END, ...STAND(DEEP_END), [-1140, 211.6], [-1090, 208]]]),
  cookoff: stop('The Gorgon\u2019s Kitchen', COOKOFF, [[GATE.x, GATE.z]], {
    out: [...OUT_WEST, ...west(WEST_END, [-1600, 168])],
    there: [],
    home: [...FROM_COOKOFF, ...west([-1540, 164], WEST_END), ...HOME_FROM_WEST],
  }, [[...STAND(COOKOFF), ...FROM_COOKOFF, [-1540, 164]]]),
  // On to the end of the road, up into the mountains, and once round in front of the arch.
  canyon: stop('So Long Canyon', { x: CANYON_STAND.x, z: CANYON_STAND.z, end: CANYON_STAND.x + ROW, y: CANYON_STAND.y }, [], {
    out: [...OUT_WEST, ...west(WEST_END)],
    there: UP_TO_CANYON,
    home: [...FROM_CANYON, ...DOWN_FROM_CANYON, ...reverse(WEST_ROAD), ...HOME_FROM_WEST],
  }, [[WEST_ROAD.at(-1)!, ...UP_TO_CANYON, [CANYON_STAND.x, CANYON_STAND.z, CANYON_STAND.y], ...FROM_CANYON, DOWN_FROM_CANYON[0]]]),
  green: stop('Gramophone Green', GREEN, [], {
    out: [...OUT_EAST, ...east(EAST_END)],
    there: TO_GREEN,
    home: [...FROM_GREEN, ...reverse(EAST_ROAD), ...HOME_FROM_EAST],
  }, [[EAST_ROAD.at(-1)!, ...TO_GREEN, ...STAND(GREEN), ...FROM_GREEN, EAST_ROAD.at(-1)!]]),
};

/** The lane at the station and the loop at its end, for whoever draws them. */
export const STATION_LANE = [curve(...PULL_OUT, [27, 27.6]), curve(...TURN_IN.slice(2))];
/** Every road out of town that buses use. */
export const BUS_ROADS: Curve[] = [
  curve([-73, 1], [-79, -1.8], ...FORGE_LANE, WEST_END), curve(...WEST_ROAD), curve([85.4, 15.4], ...HARBOUR_LANE, EAST_END), curve(...EAST_ROAD), ...Object.values(BUS_STOPS).flatMap((s) => s.roads),
];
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
