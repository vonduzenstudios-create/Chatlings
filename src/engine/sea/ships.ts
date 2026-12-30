import type { Vec3 } from '../../shared';
import { halfAt, HULLS, type Hull, type ShipType } from '../../models/ships/hulls';
import { type Attitude, courseOf, type Leg, SEA_LEVEL } from './charts';

/**
 * How ships move, and where people stand on them. Where a ship is follows from what it was told last and from the time alone,
 * so the town, the cameras and the picture always agree, and a ship under way costs nothing to send.
 */

/** What a ship was told to do: sail along a course from where it was, and stop at some point on it. */
export interface Motion {
  leg: Leg;
  berth: number;
  /** Game time of the order, how far along the course the ship was, and how fast it went. */
  at: number;
  s: number;
  v: number;
  /** Where it stops, how fast it goes in between, and how quickly it speeds up and slows down. */
  to: number;
  cruise: number;
  a: number;
}

/** A ship as everybody sees it. Plain JSON. */
export interface ShipStatus {
  id: number;
  name: string;
  type: ShipType;
  motion: Motion;
  /** When it began to sink, or null. */
  sunkAt: number | null;
}

/** Metres per second: backing out of a berth, on the open sea, coming in, and while others climb aboard. */
export const SPEEDS = { back: 3.4, sail: 9.5, slip: 6, drift: 1.6 } as const;
/** Metres per second per second. */
const EASY = 0.55, SLIDES = 1.3;
export const SINKS_IN = 15;

export const order = (leg: Leg, type: ShipType, berth: number, at: number, cruise: number, to = courseOf(leg, type, berth).length): Motion => ({ leg, berth, at, s: 0, v: 0, to, cruise, a: leg === 'slide' ? SLIDES : EASY });

/** How far along its course a ship is at some time, and how fast it goes. It speeds up, keeps going, and brakes in time to stop. */
export function travel({ at, s, v, to, cruise, a }: Motion, time: number): { s: number; v: number } {
  const t = Math.max(0, time - at), left = Math.max(0, to - s);
  if (v > cruise) {
    // Slow down first.
    const slowing = (v - cruise) / a, far = ((v + cruise) / 2) * slowing;
    if (far + cruise ** 2 / (2 * a) < left) return t < slowing ? { s: s + v * t - (a * t * t) / 2, v: v - a * t } : travel({ leg: 'slide', berth: 0, at: at + slowing, s: s + far, v: cruise, to, cruise, a }, time);
  }
  // Told to stop too late: it stops where it should, only harder.
  if (v ** 2 / (2 * a) > left) {
    const takes = left ? (2 * left) / v : 0, k = takes ? Math.min(1, t / takes) : 1;
    return { s: s + left * (2 * k - k * k), v: v * (1 - k) };
  }
  const top = Math.min(Math.max(cruise, v), Math.sqrt(a * left + (v * v) / 2));
  const up = (top - v) / a, down = top / a, even = (left - (top * top - v * v) / (2 * a) - (top * top) / (2 * a)) / (top || 1);
  if (t < up) return { s: s + v * t + (a * t * t) / 2, v: v + a * t };
  if (t < up + even) return { s: s + (top * top - v * v) / (2 * a) + top * (t - up), v: top };
  const rest = Math.max(0, up + even + down - t);
  return { s: to - (a * rest * rest) / 2, v: a * rest };
}

/** The same ship, told something else on the way. */
export function change(m: Motion, time: number, now: Partial<Pick<Motion, 'to' | 'cruise'>>): Motion {
  return { ...m, ...travel(m, time), at: time, ...now };
}

/** Game time that it will be at some point of its course, or Infinity. */
export function whenAt(m: Motion, s: number, from: number): number {
  if (s > m.to) return Infinity;
  let lo = from, hi = from + 1;
  while (travel(m, hi).s < s - 1e-3) if ((hi = from + (hi - from) * 2) > from + 5000) return Infinity;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (travel(m, mid).s < s - 1e-3) lo = mid;
    else hi = mid;
  }
  return hi;
}

const moored = (m: Motion, type: ShipType, s: number) => {
  // In a berth the sea hardly moves them.
  const { length } = courseOf(m.leg, type, m.berth), k = m.leg === 'slide' ? 0 : m.leg === 'beyond' || m.leg === 'open-sea' ? 1 : m.leg.startsWith('out ') ? s / 25 : m.leg === 'leave-home' || m.leg === 'leave-far' ? s / 25 : (length - s) / 25;
  return 0.25 + 0.75 * Math.min(1, Math.max(0, k));
};

/** How the sea rocks a ship: the larger, the calmer. */
export function rock(id: number, type: ShipType, time: number, k = 1): { heave: number; pitch: number; roll: number } {
  const calm = k * (16 / (HULLS[type].length + 6)) ** 0.6, a = id * 2.1;
  return {
    heave: 0.16 * calm * (Math.sin(time * 0.8 + a) + 0.5 * Math.sin(time * 1.27 + a * 2)),
    pitch: 0.024 * calm * Math.sin(time * 0.8 + a + 1.2),
    roll: 0.04 * calm * (Math.sin(time * 0.62 + a) + 0.35 * Math.sin(time * 1.1 + a * 3)),
  };
}

/** Where a ship is and how it lies in the water. */
export function attitudeOf({ id, type, motion, sunkAt }: Pick<ShipStatus, 'id' | 'type' | 'motion' | 'sunkAt'>, time: number, still = false): Attitude {
  const { s } = travel(motion, time), p = courseOf(motion.leg, type, motion.berth).at(s);
  const { heave, pitch, roll } = rock(id, type, time, still ? 0 : motion.leg === 'slide' ? Math.min(1, Math.max(0, s - 8) / 8) : moored(motion, type, s));
  const out: Attitude = { x: p.x, y: SEA_LEVEL + p.y + heave, z: p.z, yaw: p.yaw, pitch, roll };
  if (sunkAt === null || time < sunkAt) return out;
  // Down by the stern, slowly at first.
  const t = Math.min(1, (time - sunkAt) / SINKS_IN), hull = HULLS[type];
  out.pitch -= 0.5 * t ** 1.5;
  out.roll += 0.3 * t ** 1.4;
  out.y -= (hull.length * 0.3 + hull.masts[0].h + 6) * t ** 2.4;
  return out;
}

/** Under sail, rather than in a harbour. */
export function underSail({ type, motion }: Pick<ShipStatus, 'type' | 'motion'>, time: number): boolean {
  const { leg, berth } = motion;
  if (leg === 'beyond' || leg === 'open-sea') return true;
  if (leg.startsWith('in ')) return courseOf(leg, type, berth).length - travel(motion, time).s > 70;
  if (leg.startsWith('out ')) return travel(motion, time).s > 15;
  if (leg !== 'sail-out' && leg !== 'sail-home' && leg !== 'homeward') return leg === 'maiden' && travel(motion, time).s < courseOf(leg, type, berth).length - 40;
  return courseOf(leg, type, berth).length - travel(motion, time).s > 95;
}

// --- Decks -----------------------------------------------------------------

export interface Post extends Vec3 { yaw: number }

/** How high the deck is under somebody. The stairs to the raised deck are along both sides. */
export function deckAt(hull: Hull, z: number): number {
  const up = hull.poop - hull.deck, run = up * 0.85;
  return hull.deck + up * Math.max(0, Math.min(1, up ? (hull.aft + run - z) / run : 0));
}

/** The way down to the others: a hatch behind the first mast. */
export const hatchOf = ({ masts, deck }: Hull): Vec3 => ({ x: 0, y: deck, z: masts.length > 1 ? (masts[0].z + masts[1].z) / 2 : masts[0].z - 2.6 });
export const atWheel = ({ helm, poop }: Hull): Post => ({ x: 0, y: poop, z: helm, yaw: 0 });

/** Keeps someone on the main deck, off its edge and out of its masts. */
export function keepOnDeck(hull: Hull, p: Vec3, edge = 0.45) {
  p.z = Math.max(hull.aft + 0.4, Math.min(hull.fore, p.z));
  for (const { z } of hull.masts) {
    const dx = p.x, dz = p.z - z, d = Math.hypot(dx, dz);
    if (d < 0.6) {
      const side = dx || 0.01;
      p.x = d > 0.05 ? (dx / d) * 0.6 : Math.sign(side) * 0.6;
      p.z = d > 0.05 ? z + (dz / d) * 0.6 : z;
    }
  }
  const half = halfAt(hull, p.z) - edge;
  p.x = Math.max(-half, Math.min(half, p.x));
  p.y = hull.deck;
}

const posts = new Map<ShipType, Post[]>();
/** Where the crew stands on the way: the wheel first, then along the rails to look out, and then in between. */
export function postsOf(type: ShipType): Post[] {
  let all = posts.get(type);
  if (all) return all;
  const hull = HULLS[type], hatch = hatchOf(hull), found: (Post & { rank: number })[] = [];
  for (let z = hull.fore - 0.5; z > hull.aft + 0.6; z -= 1.2) {
    const half = halfAt(hull, z) - 0.5, n = Math.max(2, Math.floor((2 * half) / 1.05) + 1);
    for (let i = 0; i < n; i++) {
      const x = -half + (2 * half * i) / (n - 1), rail = i === 0 || i === n - 1;
      if (hull.masts.some((m) => Math.hypot(x, z - m.z) < 0.7) || Math.hypot(x, z - hatch.z) < 0.7) continue;
      found.push({ x, y: hull.deck, z, yaw: rail ? Math.sign(x) * 1.1 : 0, rank: (rail ? 0 : 20) + Math.abs(z) + (i % 2) * 0.4 });
    }
  }
  found.sort((a, b) => a.rank - b.rank);
  all = [atWheel(hull), ...found.slice(0, hull.onDeck - 1).map(({ x, y, z, yaw }) => ({ x, y, z, yaw }))];
  posts.set(type, all);
  return all;
}

/** Where the gangplank lies, and the way over it: from the jetty up to the rail and down on deck. `side` is the ship's own side. */
export const PLANK_Z = -1.6;
export function gangway(hull: Hull, side: number, jettyY: number): [foot: Vec3, rail: Vec3, deck: Vec3] {
  return [
    { x: side * (hull.beam / 2 + 2), y: jettyY - SEA_LEVEL, z: PLANK_Z },
    { x: side * (hull.half + 0.3), y: hull.deck + hull.rail + 0.1, z: PLANK_Z },
    { x: side * (hull.half - 0.55), y: hull.deck, z: PLANK_Z },
  ];
}

/** From one place on deck to another, round the masts, and by the stairs to the raised deck. */
export function deckWay(hull: Hull, from: Vec3, to: Vec3): Vec3[] {
  const way: Vec3[] = [], side = Math.sign(to.x || from.x) || 1;
  const wheel = to.z < hull.aft, stern = from.z < hull.aft;
  if (hull.poop > hull.deck && wheel !== stern) {
    const x = (Math.sign((wheel ? from : to).x) || side) * (hull.half * 0.9 - 0.5), run = (hull.poop - hull.deck) * 0.85;
    const stairs = [{ x, y: hull.deck, z: hull.aft + run + 0.2 }, { x, y: hull.poop, z: hull.aft - 0.3 }];
    return [...deckWay(hull, from, wheel ? stairs[0] : stairs[1]), ...(wheel ? [stairs[1]] : [stairs[0]]), ...deckWay(hull, wheel ? stairs[1] : stairs[0], to)];
  }
  // Past a mast rather than through it.
  for (const { z } of [...hull.masts].sort((a, b) => (a.z - b.z) * Math.sign(to.z - from.z || 1))) {
    if ((from.z - z) * (to.z - z) >= 0) continue;
    const x = from.x + ((to.x - from.x) * (z - from.z)) / (to.z - from.z);
    if (Math.abs(x) < 0.65) way.push({ x: 0.75 * (Math.sign(x) || side), y: from.z < hull.aft ? hull.poop : hull.deck, z });
  }
  way.push(to);
  return way;
}
