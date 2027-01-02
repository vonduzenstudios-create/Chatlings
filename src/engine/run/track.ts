import type { Vec3 } from '../../shared';
import { Curve } from '../sim/curve';
import { RAIL } from '../sim/rail';

/**
 * The running track: one long lap round the whole town, for training and for the town race. Places on it are given
 * as metres from the start line, and metres to the right of the middle, which is always the side away from town.
 * Everybody runs the same way round: from the stadium north, west behind the last houses, round the sky tower, down to the sea, east past the
 * beach, and back north into the stadium.
 */

const P = (x: number, z: number): Vec3 => ({ x, y: 0, z });

/** It begins at the start line, in the stadium. */
export const TRACK = new Curve([
  P(109, -40), P(108.9, -56), P(108, -74), P(104.5, -92), P(97, -109), P(85, -122), P(69, -131),
  P(49, -135.2), P(28, -137.2), P(12, -133.3), P(-2, -129.8), P(-19, -128.5), P(-35, -126), P(-51, -119.5), P(-65, -110.5), P(-79, -101.5), P(-93, -93),
  P(-104, -82), P(-109.5, -67), P(-112, -50), P(-115.5, -34), P(-119.5, -19), P(-121, -2), P(-120.5, 13), P(-120, 25), P(-116, 35.5), P(-106, 40.8), P(-92, 41), P(-76, 40.6), P(-40, 40.6),
  P(0, 40.6), P(40, 40.6), P(66, 40.6), P(82, 41), P(93.5, 38), P(100.5, 29), P(105, 17), P(108, 4), P(109, -8), P(109, -24),
], true);
export const LAP = TRACK.length;
/** From the middle to either edge, all round the town and in the stadium, where there is room for a sprint. */
export const HALF = 2.3, STADIUM_HALF = 4.4;
/** Where it is that wide: from this many metres before the line to this many after it. It takes some metres to get there and back. */
const WIDE = { before: 48, after: 7, widens: 15, narrows: 26 };
/** On either side of it, for people to stand and to walk. Nothing may be planted within this many metres of the middle. */
export const VERGE = 4.6;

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

/** Metres from the start line, less than nothing on the way to it. */
export const fromLine = (s: number) => { const d = ((s % LAP) + LAP) % LAP; return d > LAP / 2 ? d - LAP : d; };

/** From the middle to either edge, here. */
export function halfAt(s: number): number {
  const d = fromLine(s), out = d < 0 ? (-d - WIDE.before) / WIDE.widens : (d - WIDE.after) / WIDE.narrows;
  const k = 1 - Math.min(1, Math.max(0, out));
  return HALF + (STADIUM_HALF - HALF) * k * k * (3 - 2 * k);
}

/** Where people who aren't running walk along it: just outside. */
export const footwayAt = (s: number) => halfAt(s) + 0.8;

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
 * How far round the hurdles are. None stand in the stadium, where the field lines up and sprints home, nor where
 * the railway, a street or a footpath crosses the track.
 */
export const HURDLES = [42, 72, 112, 150, 176, 216, 246, 286, 330, 382, 440, 476, 512, 582, 651];
/** Metres before the line that the last of them stands. From there it is a sprint. */
export const HOME_STRAIGHT = LAP - HURDLES[HURDLES.length - 1];

/** Metres ahead on the way round, from one place to another. */
export const ahead = (from: number, to: number) => (((to - from) % LAP) + LAP) % LAP;
