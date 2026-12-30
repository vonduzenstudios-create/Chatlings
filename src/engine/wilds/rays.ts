import { SKY_RAY } from '../../models/catalogue';
import type { Vec3 } from '../../shared';
import { Curve } from '../sim/curve';
import { CAMP } from './land';

/**
 * The sky rays: giant tame creatures with a howdah on their back, which carry people from the edge of town over the mountains to
 * the Wilds and home again. Where one is follows from the time alone, like the trains, so everybody works out the same.
 */

export const RAYS = 3;
/** Where they lie down. Their nose points the way they leave. */
export const ROOST = { x: 68, z: -111, y: SKY_RAY.grounds.roost };
const NEST = { x: CAMP.x, z: CAMP.z, y: CAMP.y };

/** One round: up from town, through the gap between Cheese Mountain and the Frozen Crown, down to the camp, and back higher up. */
const FLIGHT = new Curve([
  ROOST, { x: 86, z: -113, y: 9 }, { x: 99, z: -127, y: 25 }, { x: 105, z: -155, y: 52 }, { x: 103, z: -200, y: 84 }, { x: 102, z: -245, y: 101 },
  { x: 114, z: -310, y: 106 }, { x: 132, z: -400, y: 106 }, { x: 138, z: -490, y: 98 }, { x: 134, z: -580, y: 82 }, { x: 118, z: -665, y: 58 }, { x: 88, z: -730, y: 34 }, { x: 47, z: -759, y: 15 },
  NEST, { x: -18, z: -763, y: 17 }, { x: -40, z: -744, y: 32 }, { x: -48, z: -700, y: 54 }, { x: -38, z: -620, y: 82 }, { x: -6, z: -510, y: 116 }, { x: 44, z: -400, y: 138 },
  { x: 90, z: -305, y: 142 }, { x: 101, z: -250, y: 131 }, { x: 88, z: -205, y: 103 }, { x: 70, z: -165, y: 65 }, { x: 57, z: -134, y: 27 }, { x: 55, z: -118, y: 8 },
], true);

export type RayStop = 'roost' | 'camp';
const HALT: Record<RayStop, number> = { roost: 0, camp: FLIGHT.nearest(NEST.x, NEST.z, 3)!.s };
const STAND = 18, SPEED = 25;
/** Metres per second, every second. */
const PULL = 1.7;
const RAMP = SPEED / PULL;
const flying = (metres: number) => metres / SPEED + RAMP;
const OUT = HALT.camp, BACK = FLIGHT.length - OUT;
/** Seconds for one round. */
export const RAY_PERIOD = 2 * STAND + flying(OUT) + flying(BACK);
export const FLIGHT_TIME: Record<RayStop, number> = { camp: flying(OUT), roost: flying(BACK) };

function flown(t: number, metres: number) {
  const all = flying(metres);
  if (t < RAMP) return (PULL * t * t) / 2;
  if (t > all - RAMP) return metres - (PULL * (all - t) ** 2) / 2;
  return SPEED * (t - RAMP / 2);
}
const speedAt = (t: number, metres: number) => Math.min(SPEED, PULL * t, PULL * (flying(metres) - t));

export interface RayState { s: number; speed: number; at: RayStop | null; /** Seconds until it leaves, or until it lands. */ left: number; to: RayStop }

export function rayAt(time: number, ray = 0): RayState {
  let p = (((time + (ray * RAY_PERIOD) / RAYS) % RAY_PERIOD) + RAY_PERIOD) % RAY_PERIOD;
  if (p < STAND) return { s: HALT.roost, speed: 0, at: 'roost', left: STAND - p, to: 'camp' };
  p -= STAND;
  if (p < flying(OUT)) return { s: flown(p, OUT), speed: speedAt(p, OUT), at: null, left: flying(OUT) - p, to: 'camp' };
  p -= flying(OUT);
  if (p < STAND) return { s: HALT.camp, speed: 0, at: 'camp', left: STAND - p, to: 'roost' };
  p -= STAND;
  return { s: (HALT.camp + flown(p, BACK)) % FLIGHT.length, speed: speedAt(p, BACK), at: null, left: flying(BACK) - p, to: 'roost' };
}

export interface RayPlace extends Vec3 { yaw: number; /** How much it climbs for every metre forwards. It leans into that less than it really climbs, so nobody slides off. */ climb: number }

/** The middle of a ray, at its belly. */
export function rayPlace(s: number): RayPlace {
  const on = FLIGHT.at(s), a = FLIGHT.at(s - 5), b = FLIGHT.at(s + 5), up = (b.y - a.y) / 10;
  // On the ground it lies flat, whatever comes next.
  const off = Math.min(1, Math.min(...Object.values(HALT).map((h) => { const d = Math.abs(s - h) % FLIGHT.length; return Math.min(d, FLIGHT.length - d); })) / 14);
  return { x: on.x, y: on.y, z: on.z, yaw: Math.atan2(b.x - a.x, b.z - a.z), climb: Math.max(-0.3, Math.min(0.34, up * 0.55)) * off };
}

/** The ray that lies at a stop now, or else null. */
export function rayIn(stop: RayStop, time: number): number | null {
  for (let i = 0; i < RAYS; i++) if (rayAt(time, i).at === stop) return i;
  return null;
}

/** Where people wait: on the ground, clear of the tip of a wing. */
export interface Waiting { x0: number; x1: number; z0: number; z1: number; y: number }
export const RAY_WAITING: Record<RayStop, Waiting> = {
  roost: { x0: 56, x1: 80, z0: -97, z1: -93.6, y: 0 },
  camp: { x0: 0, x1: 20, z0: CAMP.z + 14.2, z1: CAMP.z + 18.6, y: CAMP.y },
};
