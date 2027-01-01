import type { Vec3 } from '../../shared';
import { LINES_TO } from '../coach/express';
import { sheet } from '../sim/atlas';
import { bareGround } from '../sim/bareLand';
import { Curve } from '../sim/curve';
import { NESTS, type RayStop } from './nests';

/**
 * The sky rays: giant tame creatures with a howdah on their back. From the edge of town they carry people over the sea to the frozen lake on
 * Last Laugh Island, and from the ray meadow north of town to wild country that is hours away on foot. Where one is follows from the time
 * alone, like the trains, so everybody works out the same.
 */

export const ROOST = NESTS.roost, LAKE = NESTS.lake;
export type { RayStop };
/** `laugh` goes to Last Laugh Island. */
export type RayLine = 'laugh' | 'snow' | 'red' | 'dunes';
export const RAY_LINES: readonly RayLine[] = ['laugh', 'snow', 'red', 'dunes'];
/** Where each line goes. The first one is at home. */
export const RAY_STOPS: Record<RayLine, readonly [RayStop, RayStop]> = { laugh: ['roost', 'lake'], snow: ['forsnow', 'snow'], red: ['forred', 'red'], dunes: ['fordunes', 'dunes'] };

const LAUGH = sheet('laugh');

/** Seconds on the ground. */
const STAND = 18;
/** How fast they fly, and how much faster they get every second. */
interface Pace { speed: number; pull: number }
const flying = (metres: number, { speed, pull }: Pace) => metres / speed + speed / pull;

interface Flight { curve: Curve; count: number; pace: Pace; home: RayStop; far: RayStop; /** Where on the curve they lie down out there. */ halt: number; out: number; back: number; period: number; /** Seconds on the ground, and by how many it is ahead of the clock. */ stand: number; from: number }

function flight(points: Vec3[], line: RayLine, count: number, pace: Pace, from = 0): Flight {
  const [home, far] = RAY_STOPS[line], curve = new Curve(points, true), halt = curve.nearest(NESTS[far].x, NESTS[far].z, 3)!.s, out = flying(halt, pace), back = flying(curve.length - halt, pace);
  return { curve, count, pace, home, far, halt, out, back, period: 2 * STAND + out + back, stand: STAND, from };
}

/** Up and round over the stadium, over the town and the sea, in from the east beside the Horn, and home a little further north. */
const TO_THE_LAKE = flight([
  ROOST, { x: 86, z: -164, y: 9 }, { x: 102, z: -153, y: 25 }, { x: 110, z: -131, y: 43 }, { x: 107, z: -103, y: 60 }, { x: 86, z: -68, y: 76 }, { x: 44, z: -28, y: 90 }, { x: -60, z: 28, y: 104 },
  { x: -240, z: 170, y: 114 }, { x: -600, z: 420, y: 118 }, { x: -1000, z: 700, y: 118 }, { x: -1340, z: 930, y: 112 }, LAUGH.at(-460, 86, 292), LAUGH.at(-540, 60, 360), LAUGH.at(-600, 43, 392), LAUGH.at(-640, 23, 402),
  LAKE, { x: LAKE.x - 20, z: LAKE.z - 2, y: 21 }, { x: LAKE.x - 40, z: LAKE.z - 16, y: 42 }, { x: LAKE.x - 48, z: LAKE.z - 44, y: 56 }, { x: LAKE.x - 32, z: LAKE.z - 76, y: 76 }, { x: LAKE.x + 14, z: LAKE.z - 100, y: 92 },
  LAUGH.at(-560, 106, 268), { x: -1360, z: 800, y: 124 }, { x: -1000, z: 520, y: 128 }, { x: -600, z: 260, y: 124 }, { x: -320, z: 80, y: 120 }, { x: -160, z: -76, y: 106 }, { x: -70, z: -138, y: 78 }, { x: -20, z: -158, y: 52 }, { x: 18, z: -166, y: 29 }, { x: 48, z: -167, y: 9 },
], 'laugh', 2, { speed: 58, pull: 3.4 });

/** How they take off and come down again: metres in front of the nest or behind it, and how high above it. */
const UP = [[18, 4], [44, 16], [84, 34], [150, 58], [230, 76]] as const, DOWN = [[-190, 66], [-120, 40], [-66, 18], [-28, 5]] as const;
/** They turn round in half a circle of this size, this far behind the nest or beyond it. */
const TURN = 95, BEHIND = 290;
/** The highest thing near a place: a hill, or a train of the express. */
const EXPRESS = Object.values(LINES_TO);
const highest = (x: number, z: number) => Math.max(...[[0, 0], [38, 0], [-38, 0], [0, 38], [0, -38]].map(([dx, dz]) => bareGround(x + dx, z + dz)), ...EXPRESS.map((l) => (l.nearest(x, z, 60)?.y ?? -9) + 4));
/**
 * A round trip over the hills, `high` metres above them. Rays leave the way they came down, so they turn round out in front, and again
 * before they come home. Out and back they keep well apart: they come back further north for a `side` of -1, or further south.
 */
function overland(line: RayLine, high: number, aside: number, side: 1 | -1, from: number): Flight {
  const [a, b] = RAY_STOPS[line].map((stop) => NESTS[stop]), dx = b.x - a.x, dz = b.z - a.z, long = Math.hypot(dx, dz), ux = dx / long, uz = dz / long, south = Math.sign(ux) * side;
  const by = (n: Vec3 & { way: number }, list: readonly (readonly [number, number])[]) => list.map(([on, up]) => ({ x: n.x + n.way * on, y: n.y + up, z: n.z }));
  /** Straight across, some way to the side, over the highest hills nearby. */
  const across = (s0: number, s1: number, off: number) => Array.from({ length: 15 }, (_, i) => {
    const s = s0 + ((s1 - s0) * i) / 14, x = a.x + ux * s - uz * off, z = a.z + uz * s + ux * off;
    let top = 0;
    for (let k = -4; k <= 4; k++) top = Math.max(top, highest(x + ux * k * (long / 100), z + uz * k * (long / 100)));
    return { x, y: top + high, z };
  });
  /** A soft turn from one point to another, for whoever flies straight at a third one first. */
  const bend = (p: Vec3, over: { x: number; z: number }, q: Vec3) => [0.25, 0.5, 0.75].map((t) => {
    const [k, l, m] = [(1 - t) ** 2, 2 * t * (1 - t), t * t], x = k * p.x + l * over.x + m * q.x, z = k * p.z + l * over.z + m * q.z;
    return { x, y: Math.max(p.y + (q.y - p.y) * t, highest(x, z) + 34), z };
  });
  /** Half a circle, from the line that goes through a nest to the way back, or from there to it for `on` -1. */
  const round = (n: Vec3 & { way: number }, on: 1 | -1, y0: number, y1: number) => [0, 1, 2, 3, 4].map((i) => {
    const angle = (i / 4) * Math.PI, t = on > 0 ? angle : Math.PI - angle;
    const x = n.x + n.way * on * (BEHIND + Math.sin(angle) * TURN), z = n.z + side * TURN * (1 - Math.cos(t));
    return { x, y: Math.max(n.y + y0 + ((y1 - y0) * i) / 4, highest(x, z) + 34), z };
  });
  const there = across(620, long - 760, -aside * south), back = across(long - 560, 560, aside * south), [up, turned, home] = [by(a, UP), round(b, 1, 86, high), round(a, -1, high, 92)], before = { x: b.x - b.way * 270, y: b.y + 90, z: b.z };
  return flight([
    a, ...up, ...bend(up[4], { x: a.x + a.way * 430, z: a.z }, there[0]), ...there, ...bend(there[14], { x: b.x - b.way * 520, z: b.z }, before), before, ...by(b, DOWN), b, ...by(b, UP),
    ...turned, ...bend(turned[4], { x: b.x + b.way * 60, z: turned[4].z }, back[0]), ...back, ...bend(back[14], { x: a.x + a.way * 60, z: home[0].z }, home[0]), ...home, ...by(a, DOWN),
  ], line, 2, { speed: 62, pull: 3.4 }, from);
}
const FLIGHTS: Record<RayLine, Flight> = { laugh: TO_THE_LAKE, snow: overland('snow', 95, 70, -1, 0), red: overland('red', 80, 80, -1, 51), dunes: overland('dunes', 130, 80, 1, 93) };
// The three that share the ray meadow take turns, so that they never meet in the air.
const MEADOW = [FLIGHTS.snow, FLIGHTS.red, FLIGHTS.dunes], TOGETHER = Math.max(...MEADOW.map((f) => f.period));
for (const f of MEADOW) { f.stand += (TOGETHER - f.period) / 2; f.period = TOGETHER; }

/** How many rays fly on each line, and the seconds for one round. */
export const raysOn = (line: RayLine) => FLIGHTS[line].count;
export const roundOn = (line: RayLine) => FLIGHTS[line].period;
/** Seconds from the other stop to this one. */
export const flightTo = (line: RayLine, stop: RayStop) => (stop === FLIGHTS[line].home ? FLIGHTS[line].back : FLIGHTS[line].out);

function flown(t: number, metres: number, pace: Pace) {
  const { speed, pull } = pace, all = flying(metres, pace), ramp = speed / pull;
  if (t < ramp) return (pull * t * t) / 2;
  if (t > all - ramp) return metres - (pull * (all - t) ** 2) / 2;
  return speed * (t - ramp / 2);
}
const speedAt = (t: number, metres: number, pace: Pace) => Math.min(pace.speed, pace.pull * t, pace.pull * (flying(metres, pace) - t));

export interface RayState { s: number; speed: number; at: RayStop | null; /** Seconds until it leaves, or until it lands. */ left: number; to: RayStop }

export function rayAt(time: number, ray = 0, line: RayLine = 'laugh'): RayState {
  const { curve, count, pace, home, far, halt, out, back, period, stand, from } = FLIGHTS[line], rest = curve.length - halt;
  let p = (((time + from + (ray * period) / count) % period) + period) % period;
  if (p < stand) return { s: 0, speed: 0, at: home, left: stand - p, to: far };
  p -= stand;
  if (p < out) return { s: flown(p, halt, pace), speed: speedAt(p, halt, pace), at: null, left: out - p, to: far };
  p -= out;
  if (p < stand) return { s: halt, speed: 0, at: far, left: stand - p, to: home };
  p -= stand;
  return { s: (halt + flown(p, rest, pace)) % curve.length, speed: speedAt(p, rest, pace), at: null, left: back - p, to: home };
}

export interface RayPlace extends Vec3 { yaw: number; /** How much it climbs for every metre forwards. It leans into that less than it really climbs, so nobody slides off. */ climb: number; /** How high it is above the place where it lies down. */ tips: number }

/** The middle of a ray, at its belly. */
export function rayPlace(s: number, line: RayLine = 'laugh'): RayPlace {
  const { curve, halt, home, far } = FLIGHTS[line], on = curve.at(s), a = curve.at(s - 5), b = curve.at(s + 5), up = (b.y - a.y) / 10;
  // On the ground it lies flat, whatever comes next.
  const off = Math.min(1, Math.min(...[0, halt].map((h) => { const d = Math.abs(s - h) % curve.length; return Math.min(d, curve.length - d); })) / 14);
  return { x: on.x, y: on.y, z: on.z, yaw: Math.atan2(b.x - a.x, b.z - a.z), climb: Math.max(-0.3, Math.min(0.34, up * 0.55)) * off, tips: on.y - Math.min(NESTS[Math.hypot(on.x - NESTS[home].x, on.z - NESTS[home].z) < Math.hypot(on.x - NESTS[far].x, on.z - NESTS[far].z) ? home : far].y, on.y) };
}

/** The ray of a line that lies at a stop now, or else null. */
export function rayIn(stop: RayStop, time: number, line: RayLine = 'laugh'): number | null {
  for (let i = 0; i < FLIGHTS[line].count; i++) if (rayAt(time, i, line).at === stop) return i;
  return null;
}

/** Where people wait: on the ground, clear of the tip of a wing. */
export interface Waiting { x0: number; x1: number; z0: number; z1: number; y: number }
export const RAY_WAITING = Object.fromEntries((Object.keys(NESTS) as RayStop[]).map((stop) => {
  const { x, y, z, side } = NESTS[stop];
  return [stop, stop === 'roost' ? { x0: 56, x1: 80, z0: ROOST.z + 14, z1: ROOST.z + 17.4, y: 0 } : { x0: x - 7, x1: x + 7, z0: z + (side > 0 ? 15 : -19), z1: z + (side > 0 ? 19 : -15), y: y + 0.05 }];
})) as Record<RayStop, Waiting>;
