import { CANYON_STAND } from '../canyon/road';
import { GATE } from '../games/cookoff/kitchen';
import { inWorld } from '../games/gauntlet/course';
import { DECK as BAY, FOOT_Z, WAY_IN } from '../games/triathlon/course';
import { FORECOURT, POOL, STAIRS } from '../skate/pool';
import type { Vec3 } from '../../shared';
import { sheet as sheetOf } from '../sim/atlas';
import { byHill, LANDING } from '../sim/cheeseHill';
import { CROW_FIELD } from '../sim/crowField';
import { CROWN, onWay, STEPS } from '../sim/crown';

/**
 * The stations of the express: the one in town by the shore street, and one at every event place out in the country. The lines between them
 * are in express.ts. Nothing in here depends on anything but the map, so every page can work out by itself where a train is.
 */

/** Places out of town with a stand for the express. */
export type BusStopId = 'crowfield' | 'whalebay' | 'gauntlet' | 'splatter' | 'green' | 'deepend' | 'cookoff' | 'canyon' | 'crown' | 'cheese';

/** Its cars stand nose to tail this many metres apart. */
export const PITCH = 10.4;
export const FLEET = 3;
/** Metres of a whole train, from its nose to its tail. */
export const ROW = PITCH * FLEET;

/** The station in town: a track on posts beside the shore street, with a platform north of it. Trains to the west stand with their nose at `x`, those to the east at `end`. */
export const STATION = { x: 36, z: 31.9, end: 36 + ROW, y: 5.6 };
/** The platform, and the stairs at both of its ends, from the pavement up. */
export const HALT = { x0: STATION.x - 1, x1: STATION.end + 1, z0: 28.1, z1: 30.3, stairs: 9.4 };
/** On foot from the street up to the platform. */
export function upstairs(x: number): Vec3[] {
  const west = x < (HALT.x0 + HALT.x1) / 2, end = west ? HALT.x0 : HALT.x1, way = west ? 1 : -1, z = (HALT.z0 + HALT.z1) / 2;
  return [{ x: end - way * (HALT.stairs + 0.6), y: 0, z }, { x: end, y: STATION.y, z }];
}

export interface BusStop {
  /** What is on the front of the train, and on the sign at the stand. */
  name: string;
  /** The straight piece where a train stands, from its nose to its tail. */
  stand: { x: number; z: number; end: number; /** How high it is. */ y: number };
  /** The doors are on this side: 1 is the north for a train that has come from the east. Seen from its seats that is the right. */
  door: 1 | -1;
  /** It stands on posts, with a platform beside it. */
  raised?: true;
  /** Points that people pass between the train and the place itself, such as its gate. */
  way: Vec3[];
}

/** A train whose nose looks to the west, or to the east for -1. `x` is where the nose is. */
const facing = (x: number, z: number, way: 1 | -1, y = 0) => ({ x, z, end: x + way * ROW, y });
const P = (x: number, z: number, y = 0): Vec3 => ({ x, y, z });
const START_LINE = inWorld(0, 0), KITCHEN_ON = sheetOf('gorgon'), PAINT_ON = sheetOf('paintworks'), GREEN_ON = sheetOf('gramophone'), POOL_ON = sheetOf('deepend');

export const BUS_STOPS: Record<BusStopId, BusStop> = {
  crowfield: { name: 'the Harvest Cathedral', stand: facing(CROW_FIELD.x - 15, CROW_FIELD.z + 48, 1), door: 1, way: [P(CROW_FIELD.x, CROW_FIELD.z + 38)] },
  /** On the grass behind the beach, with its doors to the deck. */
  whalebay: { name: 'Whale Bay', stand: facing(WAY_IN.x - 14, BAY.z0 - 13, 1), door: -1, way: [P(WAY_IN.x, FOOT_Z - 1, -0.2), P(WAY_IN.x, BAY.z0 + 1, BAY.y)] },
  /** In front of the beach at Wallop Bay. */
  gauntlet: { name: 'Wallop Bay', stand: facing(START_LINE.x - 15, START_LINE.z - 55, 1), door: -1, way: [P(START_LINE.x, START_LINE.z - 27.6)] },
  splatter: { name: 'The Paint Works', stand: facing(PAINT_ON.x(-317), PAINT_ON.z(13.4), 1), door: 1, way: [P(PAINT_ON.x(-300), PAINT_ON.z(4))] },
  /** With its doors to the pool in the south. */
  deepend: { name: 'the Deep End', stand: facing(POOL_ON.x(-322), POOL_ON.z(43), 1), door: -1, way: [P(POOL.x, STAIRS.foot - 1.6, FORECOURT.y)] },
  /** In front of the Gorgon's Kitchen, with its doors to the gate. */
  cookoff: { name: 'The Gorgon\u2019s Kitchen', stand: facing(KITCHEN_ON.x(-449), KITCHEN_ON.z(33), 1), door: 1, way: [P(GATE.x, GATE.z)] },
  canyon: { name: 'So Long Canyon', stand: facing(CANYON_STAND.x, CANYON_STAND.z, 1, CANYON_STAND.y), door: 1, way: [] },
  green: { name: 'Gramophone Green', stand: facing(GREEN_ON.x(293), GREEN_ON.z(8), -1), door: -1, way: [] },
  /** High up at the outside of the rim, beside the way in from the cable car. */
  crown: {
    name: 'the Frozen Crown', stand: facing(CROWN.x - 50, CROWN.z + 104, 1, CROWN.y + CROWN.terrace + 0.05), door: 1, raised: true,
    way: [P(CROWN.x - 51.5, CROWN.z + 97, CROWN.y + CROWN.terrace + 0.05), P(CROWN.x - 51.5, CROWN.z + 81, CROWN.y + CROWN.terrace + 0.05), onWay(94.5, 2, CROWN.terrace + 0.05), onWay(STEPS.top + 0.2, 0, CROWN.terrace + 0.05), onWay(STEPS.foot - 0.4, 0)],
  },
  /** On the south side of the castle. The line comes round the mountain from the west. */
  cheese: {
    name: 'Cheese Mountain', stand: facing(LANDING.x - 17, LANDING.z + 10, -1, LANDING.y + 0.05), door: -1, raised: true,
    way: [P(LANDING.x - 13, LANDING.z + 1, LANDING.y + 0.05), { ...byHill(-42.5, -15.5), y: LANDING.y + 0.05 }, { ...byHill(-34, -10.6), y: LANDING.y + 0.05 }],
  },
};
