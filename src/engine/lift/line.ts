import type { Vec3 } from '../../shared';
import { CROWN, onWay, STEPS } from '../sim/crown';

/**
 * The cable car from the edge of town up to the Frozen Crown. It runs all day and all year. Where a cabin is follows from the
 * time alone, like the trains, so the simulation, the cameras and the drawing all agree.
 */

const TOP_AT = 104;
const top = onWay(TOP_AT, 0, CROWN.terrace);
/** The middles of the big wheels that the cable goes round, on the floor of each station. */
export const BASE: Vec3 = { x: 115, y: 0, z: -78 };
export const TOP: Vec3 = top;

const dx = TOP.x - BASE.x, dz = TOP.z - BASE.z;
/** From one wheel to the other, seen from above. */
export const SPAN = Math.hypot(dx, dz);
/** The way up. */
export const HEADING = Math.atan2(dx, dz);
const AHEAD = { x: dx / SPAN, z: dz / SPAN };
/** To the right on the way up. */
const RIGHT = { x: -AHEAD.z, z: AHEAD.x };

/** Metres from the middle of the line to either cable. On the way up cabins hang from the right one. */
export const ASIDE = 2.7;
/** From the floor of a cabin up to the cable, and from the ground to the floor of a station. */
export const HANGS = 5.1, FLOOR = 0.3;
/** The cable stays level for this many metres from each wheel, so that cabins pass the platforms evenly. */
const LEVEL = 8;
/** Where the masts stand, in metres from the lower wheel. The rails are at about 66. */
export const MASTS = [30, 88];
/** Height of a mast. As much of it as it takes is underground. */
export const MAST = 34;
/** How far the cable hangs down between two of them. */
const SAG = 1.6;

const holds = [LEVEL, ...MASTS, SPAN - LEVEL];
/** Height of the floor of a cabin, some metres along the line. */
export function floorAt(t: number): number {
  const low = BASE.y + FLOOR, high = TOP.y + FLOOR;
  if (t <= LEVEL) return low;
  if (t >= SPAN - LEVEL) return high;
  // Up a little faster at first, to be well over the trains.
  const up = (at: number) => { const k = (at - LEVEL) / (SPAN - 2 * LEVEL); return low + (high - low) * (k + 0.07 * Math.sin(k * Math.PI)); };
  const i = holds.findIndex((h) => h >= t), a = holds[i - 1], b = holds[i], k = (t - a) / (b - a);
  return up(a) + (up(b) - up(a)) * k - 4 * SAG * k * (1 - k);
}

/** A point beside the line: metres along it, to the right of it, and above the floor of the cabins. */
export function beside(t: number, right: number, up = 0): Vec3 {
  return { x: BASE.x + AHEAD.x * t + RIGHT.x * right, y: floorAt(t) + up, z: BASE.z + AHEAD.z * t + RIGHT.z * right };
}

// --- Round and round --------------------------------------------------------

const BEND = Math.PI * ASIDE;
/** Metres once round: up on the right, round the wheel, down on the left, and round the other wheel. */
export const ROUND = 2 * SPAN + 2 * BEND;

/** A place on the cable, and the way it goes there. */
function onCable(s: number): Vec3 & { yaw: number; t: number } {
  if (s < SPAN) return { ...beside(s, ASIDE), yaw: HEADING, t: s };
  if (s < SPAN + BEND) {
    const a = (s - SPAN) / ASIDE;
    return { ...beside(SPAN + Math.sin(a) * ASIDE, Math.cos(a) * ASIDE), yaw: HEADING + a, t: SPAN };
  }
  if (s < 2 * SPAN + BEND) return { ...beside(2 * SPAN + BEND - s, -ASIDE), yaw: HEADING + Math.PI, t: 2 * SPAN + BEND - s };
  const a = (s - 2 * SPAN - BEND) / ASIDE;
  return { ...beside(-Math.sin(a) * ASIDE, -Math.cos(a) * ASIDE), yaw: HEADING + Math.PI + a, t: 0 };
}

/** Metres per second past the platforms and out on the line, and how quickly cabins change from one to the other. */
const CREEP = 1.8, CRUISE = 7, PULL = 2.4;
export const CABINS = 12;

const STEP = 0.25;
/** Seconds that it takes from the lower wheel to each quarter of a metre. */
const TIMES: number[] = [0];
for (let s = 0; s < ROUND; s += STEP) {
  const t = onCable(s).t, open = Math.max(0, Math.min(t - 6, SPAN - 6 - t));
  TIMES.push(TIMES[TIMES.length - 1] + STEP / Math.min(CRUISE, Math.sqrt(CREEP ** 2 + 2 * PULL * open)));
}
/** Seconds once round, and from one cabin to the next. */
export const LAP = TIMES[TIMES.length - 1];
export const EVERY = LAP / CABINS;

const secondsTo = (s: number) => { const k = s / STEP, i = Math.floor(k); return TIMES[i] + (TIMES[i + 1] - TIMES[i]) * (k - i); };
function placeAt(seconds: number): number {
  const u = ((seconds % LAP) + LAP) % LAP;
  let lo = 0, hi = TIMES.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (TIMES[mid] <= u) lo = mid; else hi = mid; }
  return (lo + (u - TIMES[lo]) / (TIMES[hi] - TIMES[lo])) * STEP;
}

export interface CabinPlace extends Vec3 { yaw: number; /** Metres along the line. */ t: number; /** On its way up. */ up: boolean }

/** Where the floor of a cabin is. It swings a little in the wind. */
export function cabinAt(cabin: number, time: number): CabinPlace {
  const s = placeAt(time - cabin * EVERY);
  return { ...onCable(s), up: s < SPAN };
}

/** Where people get on and off, in metres along the cable. */
export const MARKS = { up: { on: 3, off: SPAN - 2 }, down: { on: SPAN + BEND + 3, off: 2 * SPAN + BEND - 2 } };
const AT = { up: { on: secondsTo(MARKS.up.on), off: secondsTo(MARKS.up.off) }, down: { on: secondsTo(MARKS.down.on), off: secondsTo(MARKS.down.off) } };
/** Seconds from one platform to the other. */
export const RIDE = { up: AT.up.off - AT.up.on, down: AT.down.off - AT.down.on };

/** The first cabin to pass the platform at some moment or later, and when it does. */
export function nextCabin(way: 'up' | 'down', from: number): { cabin: number; at: number } {
  const n = Math.ceil((from - AT[way].on) / EVERY);
  return { cabin: ((n % CABINS) + CABINS) % CABINS, at: AT[way].on + n * EVERY };
}

/** Somewhere on the platform where people wait for the way up or down, or get off: metres towards the middle of the line, and out from the cable. */
export const platform = (way: 'up' | 'down', end: 'on' | 'off', along = 0, out = 2.1): Vec3 => {
  const p = onCable(MARKS[way][end] + along), side = way === 'up' ? 1 : -1;
  return { ...beside(p.t, side * (ASIDE + out)) };
};

/** On foot between the platforms at the top and the lake: past the big wheel, along the avenue, through the gate and down the steps. */
export const AVENUE: Vec3[] = [onWay(94, 0, CROWN.terrace + 0.05), onWay(STEPS.top + 0.2, 0, CROWN.terrace + 0.05), onWay(65, 0, 0)];
