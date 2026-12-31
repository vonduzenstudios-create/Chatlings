import type { Vec3 } from '../../shared';
import { sheet } from './atlas';
import type { RayStop } from '../wilds/nests';
import { BARLEYWICK_RAIL_Z, DEEPEND_RAIL_Z, MOUNTAIN_RAIL_Z, RAIL, RAIL_Z, SALTMERE_RAIL_Z } from './rail';

/**
 * Where the trains are at a given time. Pure functions, so the camera can plan ahead and every page can work out
 * the same thing. All trains go round the loop the same way, evenly spread out over the time that one round takes.
 */

export const TRAINS = 8;
/** The engine, then closed and open carriages in turn. */
export const TRAIN_CARS = 5;
export const CAR_SPACING = 7.4;
export const TRAIN_LENGTH = TRAIN_CARS * CAR_SPACING;
/** Open ones, where people can be seen on their seats, counted from the engine. */
export const OPEN_CARS = [2, 4];

export type RailStop = 'town' | 'barley' | 'mountain' | 'pool' | 'salt';
/** The stops of the trains, and those of the sky rays, which are in wilds/rays.ts. */
export type StopId = RailStop | RayStop;
/** In the order in which every train comes to them. */
export const STOPS: RailStop[] = ['town', 'barley', 'mountain', 'pool', 'salt'];
const N = STOPS.length;
/** The middle of the platform where people wait, and which way the trains run past it: 1 is to the east. */
export const HALTS: Record<RailStop, { x: number; z: number; way: 1 | -1; /** The platform lies on this side of the rails: -1 is north. */ side: 1 | -1 }> = {
  town: { x: -35, z: RAIL_Z, way: 1, side: -1 },
  barley: { x: sheet('barleywick').x(282), z: BARLEYWICK_RAIL_Z, way: 1, side: 1 },
  mountain: { x: sheet('mine').x(80), z: MOUNTAIN_RAIL_Z, way: -1, side: -1 },
  pool: { x: sheet('deepend').x(-332), z: DEEPEND_RAIL_Z, way: 1, side: 1 },
  salt: { x: sheet('saltmere').x(-262), z: SALTMERE_RAIL_Z, way: 1, side: 1 },
};
/** Where the nose of a train is when it stands at each station, in metres along the line. The carriage in the middle of the train stands near the middle of the platform, and nothing blocks the crossing in town. */
const NOSE = Object.fromEntries(STOPS.map((stop) => { const { x, z, way } = HALTS[stop]; return [stop, RAIL.nearest(x + 26 * way, z, 5)!.s]; })) as Record<RailStop, number>;
/** Seconds that a train stands at every station. */
const STAND = 12;
const SPEED = 90;
/** Metres per second, every second. */
const PULL = 4;

const RAMP = SPEED / PULL;
/** Seconds to roll from one stop to the next over some metres. */
const rolling = (metres: number) => metres / SPEED + RAMP;
/** Metres from each stop to the next. */
const LEGS = STOPS.map((stop, i) => (((NOSE[STOPS[(i + 1) % N]] - NOSE[stop]) % RAIL.length) + RAIL.length) % RAIL.length);
/** Seconds for one round. */
export const TRAIN_PERIOD = LEGS.reduce((sum, metres) => sum + STAND + rolling(metres), 0);
/** Seconds from leaving one station until standing in another. */
export function rideBetween(from: RailStop, to: RailStop): number {
  let seconds = 0;
  for (let i = STOPS.indexOf(from); ; i = (i + 1) % N) {
    seconds += rolling(LEGS[i]);
    if (STOPS[(i + 1) % N] === to) return seconds;
    seconds += STAND;
  }
}

/** How far a train has come, some seconds after setting off for a stop that is `metres` away. */
function rolled(t: number, metres: number) {
  const all = rolling(metres);
  if (t < RAMP) return (PULL * t * t) / 2;
  if (t > all - RAMP) return metres - (PULL * (all - t) ** 2) / 2;
  return SPEED * (t - RAMP / 2);
}

export interface TrainState {
  /** Where its nose is, in metres along the line. */
  s: number;
  speed: number;
  /** The station it stands at. */
  at: RailStop | null;
  /** Seconds until it leaves that station, or until it reaches the next one. */
  left: number;
  /** Where it is going, or where it goes after the station it stands at. */
  to: RailStop;
}

export function trainAt(time: number, train = 0): TrainState {
  let p = (((time + (train * TRAIN_PERIOD) / TRAINS) % TRAIN_PERIOD) + TRAIN_PERIOD) % TRAIN_PERIOD;
  for (let i = 0; ; i = (i + 1) % N) {
    const at = STOPS[i], to = STOPS[(i + 1) % N], metres = LEGS[i], all = rolling(metres);
    if (p < STAND) return { s: NOSE[at], speed: 0, at, left: STAND - p, to };
    p -= STAND;
    if (p < all) return { s: (NOSE[at] + rolled(p, metres)) % RAIL.length, speed: speedAt(p, metres), at: null, left: all - p, to };
    p -= all;
  }
}

const speedAt = (t: number, metres: number) => Math.min(SPEED, PULL * t, PULL * (rolling(metres) - t));

export interface CarPlace extends Vec3 { yaw: number; /** How much it climbs for every metre forwards. */ climb: number }

/** Where one car is, for a train with its nose at `s`. It rests on the line at both ends, like the real thing. */
export function carAt(s: number, car: number): CarPlace {
  const middle = s - CAR_SPACING * (car + 0.5);
  const front = RAIL.at(middle + 2.4), back = RAIL.at(middle - 2.4);
  return {
    x: (front.x + back.x) / 2, y: (front.y + back.y) / 2, z: (front.z + back.z) / 2,
    yaw: Math.atan2(front.x - back.x, front.z - back.z), climb: (front.y - back.y) / 4.8,
  };
}

/** The train that stands at a station now, or else null. */
export function trainIn(stop: RailStop, time: number): number | null {
  for (let i = 0; i < TRAINS; i++) if (trainAt(time, i).at === stop) return i;
  return null;
}

/** Is any part of a train within some metres of this point of the line, now or in the next few seconds? */
export function trainNear(s: number, margin: number, time: number, ahead: number): boolean {
  for (let i = 0; i < TRAINS; i++) for (let k = 0; k <= ahead; k++) {
    const behindNose = (((trainAt(time + k, i).s + margin - s) % RAIL.length) + RAIL.length) % RAIL.length;
    if (behindNose < TRAIN_LENGTH + 2 * margin) return true;
  }
  return false;
}
