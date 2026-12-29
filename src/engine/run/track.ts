import type { Vec3 } from '../../shared';
import { Curve } from '../sim/curve';
import { RAIL } from '../sim/rail';

/**
 * The running track: one long lap round the whole town, for training and for the town race. Places on it are given
 * as metres from the start line, and metres to the right of the middle, which is always the side away from town.
 * Everybody runs the same way round: east past the beach, north, west behind the last houses, and back down to the sea.
 */

const P = (x: number, z: number): Vec3 => ({ x, y: 0, z });

/** It begins at the start line. */
export const TRACK = new Curve([
  P(11, 40.6), P(40, 40.6), P(66, 40.6), P(82, 41), P(93, 38), P(98.5, 28), P(101, 13), P(100.5, -3), P(99, -18), P(98.5, -34), P(95, -50), P(85, -64), P(68, -74),
  P(48, -81), P(28, -83.2), P(12, -79.3), P(-2, -75.8), P(-19, -74.5), P(-35, -72), P(-49, -64), P(-59, -52), P(-70, -43), P(-84, -35), P(-98, -33),
  P(-112, -32), P(-120, -21), P(-121, -2), P(-120.5, 13), P(-120, 25), P(-116, 35.5), P(-106, 40.8), P(-92, 41), P(-76, 40.6), P(-40, 40.6),
], true);
export const LAP = TRACK.length;
/** From the middle to either edge. */
export const HALF = 2.3;
/** On either side of it, for people to stand and to walk. Nothing may be planted within this many metres of the middle. */
export const VERGE = 4.6;
/** Where people who aren't running walk along it: just outside. */
export const FOOTWAY = 3.1;

/** Somewhere on the track, with the way it runs there. */
export function onTrack(s: number, u: number) {
  const p = TRACK.at(s);
  return { x: p.x - Math.cos(p.heading) * u, z: p.z + Math.sin(p.heading) * u, heading: p.heading };
}

/** How far round somebody is, and how far to the right. Null when they are nowhere near it. */
export function trackAt(x: number, z: number, within = 12): { s: number; u: number } | null {
  const p = TRACK.nearest(x, z, within);
  return p && { s: p.s, u: p.side * p.d };
}

/** Where the railway crosses it. */
export interface Crossing {
  /** The stretch that has to stay clear for a train, and the middle of it. */
  from: number; to: number; s: number;
  /** Metres along the railway. */
  rail: number;
  x: number; z: number;
}

/** From the middle of the rails to where it is safe. */
const CLEAR = 2;
export const RAILWAY: Crossing[] = [];
for (let s = 0, open: Crossing | null = null; s < LAP; s += 0.25) {
  // The rails cross at a slant, so one edge of the track gets there long before the other.
  const { x, z } = TRACK.at(s), rail = [0, -HALF, HALF].map((u) => { const p = onTrack(s, u); return RAIL.nearest(p.x, p.z, CLEAR); }).find((r) => r);
  if (!rail) {
    if (open && s > open.to + 8) open = null;
    continue;
  }
  if (!open) RAILWAY.push((open = { from: s, to: s, s, rail: rail.s, x, z }));
  open.to = s;
  open.s = (open.from + open.to) / 2;
}
for (const c of RAILWAY) {
  const { x, z } = TRACK.at(c.s);
  Object.assign(c, { x, z, rail: RAIL.nearest(x, z, 6)!.s });
}

/**
 * How far round the hurdles are. None stand on the last stretch, where the field lines up and sprints home, nor where
 * the railway, a street or a footpath crosses the track.
 */
export const HURDLES = [38, 62, 108, 140, 172, 204, 256, 316, 346, 376, 406, 438, 498, 526];
/** Metres before the line that the last of them stands. From there it is a sprint. */
export const HOME_STRAIGHT = LAP - HURDLES[HURDLES.length - 1];

/** Metres ahead on the way round, from one place to another. */
export const ahead = (from: number, to: number) => (((to - from) % LAP) + LAP) % LAP;
