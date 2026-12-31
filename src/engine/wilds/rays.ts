import { SKY_RAY } from '../../models/catalogue';
import type { Vec3 } from '../../shared';
import { ICE_LAKE, ROYALE } from '../arena/royale/land';
import { sheet } from '../sim/atlas';
import { Curve } from '../sim/curve';

/**
 * The sky rays: giant tame creatures with a howdah on their back, which carry people from the edge of town over the sea to the
 * frozen lake on Last Laugh Island, and home again. Where one is follows from the time alone, like the trains, so everybody works out the same.
 */

/** Where they lie down. Their nose points the way they leave. */
export const ROOST = { x: 68, z: -111, y: SKY_RAY.grounds.roost };
export const LAKE = { x: ROYALE.x + ICE_LAKE.x, z: ROYALE.z + ICE_LAKE.z, y: ICE_LAKE.y };

export type RayStop = 'roost' | 'lake';
/** `laugh` goes to Last Laugh Island. */
export type RayLine = 'laugh';
export const RAY_LINES: readonly RayLine[] = ['laugh'];

const LAUGH = sheet('laugh');

/** Seconds on the ground. */
const STAND = 18;
/** How fast they fly, and how much faster they get every second. */
interface Pace { speed: number; pull: number }
const flying = (metres: number, { speed, pull }: Pace) => metres / speed + speed / pull;

interface Flight { curve: Curve; count: number; pace: Pace; far: RayStop; /** Where on the curve they lie down out there. */ halt: number; out: number; back: number; period: number }

function flight(points: Vec3[], nest: Vec3, far: RayStop, count: number, pace: Pace): Flight {
  const curve = new Curve(points, true), halt = curve.nearest(nest.x, nest.z, 3)!.s, out = flying(halt, pace), back = flying(curve.length - halt, pace);
  return { curve, count, pace, far, halt, out, back, period: 2 * STAND + out + back };
}

/** Up and round over the stadium, over the town and the sea, in from the east beside the Horn, and home a little further north. */
const TO_THE_LAKE = flight([
  ROOST, { x: 86, z: -110, y: 9 }, { x: 102, z: -99, y: 25 }, { x: 109, z: -78, y: 43 }, { x: 103, z: -54, y: 60 }, { x: 80, z: -34, y: 76 }, { x: 40, z: -14, y: 90 }, { x: -60, z: 28, y: 104 },
  { x: -240, z: 170, y: 114 }, { x: -600, z: 420, y: 118 }, { x: -1000, z: 700, y: 118 }, { x: -1340, z: 930, y: 112 }, LAUGH.at(-460, 86, 292), LAUGH.at(-540, 60, 360), LAUGH.at(-600, 43, 392), LAUGH.at(-640, 23, 402),
  LAKE, { x: LAKE.x - 20, z: LAKE.z - 2, y: 21 }, { x: LAKE.x - 40, z: LAKE.z - 16, y: 42 }, { x: LAKE.x - 48, z: LAKE.z - 44, y: 56 }, { x: LAKE.x - 32, z: LAKE.z - 76, y: 76 }, { x: LAKE.x + 14, z: LAKE.z - 100, y: 92 },
  LAUGH.at(-560, 106, 268), { x: -1360, z: 800, y: 124 }, { x: -1000, z: 520, y: 128 }, { x: -600, z: 260, y: 124 }, { x: -320, z: 80, y: 120 }, { x: -160, z: -34, y: 106 }, { x: -70, z: -86, y: 78 }, { x: -20, z: -104, y: 52 }, { x: 18, z: -112, y: 29 }, { x: 48, z: -113, y: 9 },
], LAKE, 'lake', 2, { speed: 58, pull: 3.4 });
const FLIGHTS: Record<RayLine, Flight> = { laugh: TO_THE_LAKE };

/** How many rays fly on each line, and the seconds for one round. */
export const raysOn = (line: RayLine) => FLIGHTS[line].count;
export const roundOn = (line: RayLine) => FLIGHTS[line].period;
/** Seconds from the other stop to this one. */
export const flightTo = (line: RayLine, stop: RayStop) => (stop === 'roost' ? FLIGHTS[line].back : FLIGHTS[line].out);

function flown(t: number, metres: number, pace: Pace) {
  const { speed, pull } = pace, all = flying(metres, pace), ramp = speed / pull;
  if (t < ramp) return (pull * t * t) / 2;
  if (t > all - ramp) return metres - (pull * (all - t) ** 2) / 2;
  return speed * (t - ramp / 2);
}
const speedAt = (t: number, metres: number, pace: Pace) => Math.min(pace.speed, pace.pull * t, pace.pull * (flying(metres, pace) - t));

export interface RayState { s: number; speed: number; at: RayStop | null; /** Seconds until it leaves, or until it lands. */ left: number; to: RayStop }

export function rayAt(time: number, ray = 0, line: RayLine = 'laugh'): RayState {
  const { curve, count, pace, far, halt, out, back, period } = FLIGHTS[line], home = curve.length - halt;
  let p = (((time + (ray * period) / count) % period) + period) % period;
  if (p < STAND) return { s: 0, speed: 0, at: 'roost', left: STAND - p, to: far };
  p -= STAND;
  if (p < out) return { s: flown(p, halt, pace), speed: speedAt(p, halt, pace), at: null, left: out - p, to: far };
  p -= out;
  if (p < STAND) return { s: halt, speed: 0, at: far, left: STAND - p, to: 'roost' };
  p -= STAND;
  return { s: (halt + flown(p, home, pace)) % curve.length, speed: speedAt(p, home, pace), at: null, left: back - p, to: 'roost' };
}

export interface RayPlace extends Vec3 { yaw: number; /** How much it climbs for every metre forwards. It leans into that less than it really climbs, so nobody slides off. */ climb: number }

/** The middle of a ray, at its belly. */
export function rayPlace(s: number, line: RayLine = 'laugh'): RayPlace {
  const { curve, halt } = FLIGHTS[line], on = curve.at(s), a = curve.at(s - 5), b = curve.at(s + 5), up = (b.y - a.y) / 10;
  // On the ground it lies flat, whatever comes next.
  const off = Math.min(1, Math.min(...[0, halt].map((h) => { const d = Math.abs(s - h) % curve.length; return Math.min(d, curve.length - d); })) / 14);
  return { x: on.x, y: on.y, z: on.z, yaw: Math.atan2(b.x - a.x, b.z - a.z), climb: Math.max(-0.3, Math.min(0.34, up * 0.55)) * off };
}

/** The ray of a line that lies at a stop now, or else null. */
export function rayIn(stop: RayStop, time: number, line: RayLine = 'laugh'): number | null {
  for (let i = 0; i < FLIGHTS[line].count; i++) if (rayAt(time, i, line).at === stop) return i;
  return null;
}

/** Where people wait: on the ground, clear of the tip of a wing. */
export interface Waiting { x0: number; x1: number; z0: number; z1: number; y: number }
export const RAY_WAITING: Record<RayStop, Waiting> = {
  roost: { x0: 56, x1: 80, z0: -97, z1: -93.6, y: 0 },
  lake: { x0: LAKE.x - 7, x1: LAKE.x + 7, z0: LAKE.z + 15, z1: LAKE.z + 19, y: LAKE.y + 0.05 },
};
