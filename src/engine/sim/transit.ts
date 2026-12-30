import type { Vec3 } from '../../shared';
import type { RayStop } from '../wilds/rays';
import { MOUNTAIN_RAIL_Z, RAIL, RAIL_Z } from './rail';

/**
 * Where the trains are at a given time. Pure functions, so the camera can plan ahead and every page can work out
 * the same thing. Both trains go round the loop the same way, half a round apart.
 */

export const TRAINS = 2;
/** The engine, then closed and open carriages in turn. */
export const TRAIN_CARS = 5;
export const CAR_SPACING = 7.4;
export const TRAIN_LENGTH = TRAIN_CARS * CAR_SPACING;
/** Open ones, where people can be seen on their seats, counted from the engine. */
export const OPEN_CARS = [2, 4];

export type RailStop = 'town' | 'mountain';
/** The stops of the trains, and those of the sky rays, which are in wilds/rays.ts. */
export type StopId = RailStop | RayStop;
export const STOPS: RailStop[] = ['town', 'mountain'];
/** Where the nose of a train is when it stands at each station, in metres along the line, and for how long it stands. */
const NOSE: Record<RailStop, number> = {
  // The carriage in the middle of the train stands at the middle of the platform, and nothing blocks the crossing.
  town: RAIL.nearest(-9, RAIL_Z, 5)!.s,
  mountain: RAIL.nearest(54.1, MOUNTAIN_RAIL_Z, 5)!.s,
};
const STAND = 14;
const SPEED = 15;
/** Metres per second, every second. */
const PULL = 1.1;

const RAMP = SPEED / PULL;
/** Seconds to roll from one stop to the next over some metres. */
const rolling = (metres: number) => metres / SPEED + RAMP;
const OUT = NOSE.mountain - NOSE.town, BACK = RAIL.length - OUT;
/** Seconds for one round. */
export const TRAIN_PERIOD = 2 * STAND + rolling(OUT) + rolling(BACK);
export const RIDE: Record<RailStop, number> = { mountain: rolling(OUT), town: rolling(BACK) };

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
  if (p < STAND) return { s: NOSE.town, speed: 0, at: 'town', left: STAND - p, to: 'mountain' };
  p -= STAND;
  if (p < rolling(OUT)) return { s: NOSE.town + rolled(p, OUT), speed: speedAt(p, OUT), at: null, left: rolling(OUT) - p, to: 'mountain' };
  p -= rolling(OUT);
  if (p < STAND) return { s: NOSE.mountain, speed: 0, at: 'mountain', left: STAND - p, to: 'town' };
  p -= STAND;
  return { s: (NOSE.mountain + rolled(p, BACK)) % RAIL.length, speed: speedAt(p, BACK), at: null, left: rolling(BACK) - p, to: 'town' };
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
