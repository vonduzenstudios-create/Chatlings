import { SKY_RAY } from '../../models/catalogue';
import type { Vec3 } from '../../shared';
import { ICE_LAKE, ROYALE } from '../arena/royale/land';
import { sheet } from '../sim/atlas';
import { Curve } from '../sim/curve';
import { CAMP } from './land';

/**
 * The sky rays: giant tame creatures with a howdah on their back, which carry people from the edge of town to where the magic
 * creatures live, and home again. Some fly over the mountains to the Wilds, and others over the town to the frozen lake on Last
 * Laugh Island. Where one is follows from the time alone, like the trains, so everybody works out the same.
 */

/** Where they lie down. Their nose points the way they leave. */
export const ROOST = { x: 68, z: -111, y: SKY_RAY.grounds.roost };
const NEST = { x: CAMP.x, z: CAMP.z, y: CAMP.y };
export const LAKE = { x: ROYALE.x + ICE_LAKE.x, z: ROYALE.z + ICE_LAKE.z, y: ICE_LAKE.y };

export type RayStop = 'roost' | 'camp' | 'lake';
/** `rays` go to the Wilds, and `laugh` to Last Laugh Island. */
export type RayLine = 'rays' | 'laugh';
export const RAY_LINES: readonly RayLine[] = ['rays', 'laugh'];

const LAUGH = sheet('laugh');

/** Seconds on the ground. */
const STAND = 18;
/** How fast they fly, and how much faster they get every second. */
interface Pace { speed: number; pull: number }
const flying = (metres: number, { speed, pull }: Pace) => metres / speed + speed / pull;

interface Flight { curve: Curve; count: number; pace: Pace; far: RayStop; /** Where on the curve they lie down out there. */ halt: number; out: number; back: number; /** How long they lie there. */ stays: number; period: number; /** Seconds by which it is ahead. */ ahead: number }

function flight(points: Vec3[], nest: Vec3, far: RayStop, count: number, pace: Pace, every?: number): Flight {
  const curve = new Curve(points, true), halt = curve.nearest(nest.x, nest.z, 3)!.s, out = flying(halt, pace), back = flying(curve.length - halt, pace);
  // Both lines share the roost, so one comes in some time after the other has left.
  const stays = every ? count * every - STAND - out - back : STAND;
  return { curve, count, pace, far, halt, out, back, stays, period: STAND + stays + out + back, ahead: every ? every / 2 : 0 };
}

/** Near the Wilds the way was drawn round a camp at 10, -764. */
const over = ([x, z, y]: readonly [number, number, number]) => ({ x: x - 10 + CAMP.x, z: z + 764 + CAMP.z, y });
/** Up from town, over the forest and Long Water to the north coast, down to the camp, and back higher up. */
const TO_THE_WILDS = flight([
  ROOST, { x: 86, z: -113, y: 9 }, { x: 99, z: -127, y: 25 }, { x: 105, z: -155, y: 52 }, { x: 103, z: -200, y: 84 }, { x: 102, z: -280, y: 108 }, { x: 110, z: -460, y: 124 }, { x: 130, z: -900, y: 128 }, { x: 150, z: -1500, y: 130 }, { x: 140, z: -2100, y: 112 },
  { x: 120, z: -2700, y: 118 }, { x: 100, z: -3200, y: 132 }, { x: 74, z: -3560, y: 128 }, ...([[132, -400, 106], [138, -490, 98], [134, -580, 82], [118, -665, 58], [88, -730, 34], [47, -759, 15]] as const).map(over),
  NEST, ...([[-18, -763, 17], [-40, -744, 32], [-48, -700, 54], [-38, -620, 82], [-6, -510, 116], [14, -400, 138]] as const).map(over), { x: -76, z: -3500, y: 148 }, { x: -60, z: -3200, y: 150 }, { x: -20, z: -2700, y: 140 }, { x: 0, z: -2100, y: 130 },
  { x: 10, z: -1500, y: 148 }, { x: 20, z: -900, y: 146 }, { x: 60, z: -460, y: 142 }, { x: 88, z: -300, y: 136 }, { x: 99, z: -250, y: 126 }, { x: 88, z: -205, y: 103 }, { x: 70, z: -165, y: 65 }, { x: 57, z: -134, y: 27 }, { x: 55, z: -118, y: 8 },
], NEST, 'camp', 4, { speed: 62, pull: 3.4 });
/** Up and round over the stadium, over the town and the sea, in from the east beside the Horn, and home a little further north. */
const TO_THE_LAKE = flight([
  ROOST, { x: 86, z: -110, y: 9 }, { x: 102, z: -99, y: 25 }, { x: 109, z: -78, y: 43 }, { x: 103, z: -54, y: 60 }, { x: 80, z: -34, y: 76 }, { x: 40, z: -14, y: 90 }, { x: -60, z: 28, y: 104 },
  { x: -240, z: 170, y: 114 }, { x: -600, z: 420, y: 118 }, { x: -1000, z: 700, y: 118 }, { x: -1340, z: 930, y: 112 }, LAUGH.at(-460, 86, 292), LAUGH.at(-540, 60, 360), LAUGH.at(-600, 43, 392), LAUGH.at(-640, 23, 402),
  LAKE, { x: LAKE.x - 20, z: LAKE.z - 2, y: 21 }, { x: LAKE.x - 40, z: LAKE.z - 16, y: 42 }, { x: LAKE.x - 48, z: LAKE.z - 44, y: 56 }, { x: LAKE.x - 32, z: LAKE.z - 76, y: 76 }, { x: LAKE.x + 14, z: LAKE.z - 100, y: 92 },
  LAUGH.at(-560, 106, 268), { x: -1360, z: 800, y: 124 }, { x: -1000, z: 520, y: 128 }, { x: -600, z: 260, y: 124 }, { x: -320, z: 80, y: 120 }, { x: -160, z: -34, y: 106 }, { x: -70, z: -86, y: 78 }, { x: -20, z: -104, y: 52 }, { x: 18, z: -112, y: 29 }, { x: 48, z: -113, y: 9 },
], LAKE, 'lake', 2, { speed: 58, pull: 3.4 }, TO_THE_WILDS.period / TO_THE_WILDS.count);
const FLIGHTS: Record<RayLine, Flight> = { rays: TO_THE_WILDS, laugh: TO_THE_LAKE };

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

export function rayAt(time: number, ray = 0, line: RayLine = 'rays'): RayState {
  const { curve, count, pace, far, halt, out, back, stays, period, ahead } = FLIGHTS[line], home = curve.length - halt;
  let p = (((time + ahead + (ray * period) / count) % period) + period) % period;
  if (p < STAND) return { s: 0, speed: 0, at: 'roost', left: STAND - p, to: far };
  p -= STAND;
  if (p < out) return { s: flown(p, halt, pace), speed: speedAt(p, halt, pace), at: null, left: out - p, to: far };
  p -= out;
  if (p < stays) return { s: halt, speed: 0, at: far, left: stays - p, to: 'roost' };
  p -= stays;
  return { s: (halt + flown(p, home, pace)) % curve.length, speed: speedAt(p, home, pace), at: null, left: back - p, to: 'roost' };
}

export interface RayPlace extends Vec3 { yaw: number; /** How much it climbs for every metre forwards. It leans into that less than it really climbs, so nobody slides off. */ climb: number }

/** The middle of a ray, at its belly. */
export function rayPlace(s: number, line: RayLine = 'rays'): RayPlace {
  const { curve, halt } = FLIGHTS[line], on = curve.at(s), a = curve.at(s - 5), b = curve.at(s + 5), up = (b.y - a.y) / 10;
  // On the ground it lies flat, whatever comes next.
  const off = Math.min(1, Math.min(...[0, halt].map((h) => { const d = Math.abs(s - h) % curve.length; return Math.min(d, curve.length - d); })) / 14);
  return { x: on.x, y: on.y, z: on.z, yaw: Math.atan2(b.x - a.x, b.z - a.z), climb: Math.max(-0.3, Math.min(0.34, up * 0.55)) * off };
}

/** The ray of a line that lies at a stop now, or else null. */
export function rayIn(stop: RayStop, time: number, line: RayLine = 'rays'): number | null {
  for (let i = 0; i < FLIGHTS[line].count; i++) if (rayAt(time, i, line).at === stop) return i;
  return null;
}

/** Where people wait: on the ground, clear of the tip of a wing. */
export interface Waiting { x0: number; x1: number; z0: number; z1: number; y: number }
export const RAY_WAITING: Record<RayStop, Waiting> = {
  roost: { x0: 56, x1: 80, z0: -97, z1: -93.6, y: 0 },
  camp: { x0: CAMP.x - 10, x1: CAMP.x + 10, z0: CAMP.z + 14.2, z1: CAMP.z + 18.6, y: CAMP.y },
  lake: { x0: LAKE.x - 7, x1: LAKE.x + 7, z0: LAKE.z + 15, z1: LAKE.z + 19, y: LAKE.y + 0.05 },
};
