import type { Vec3 } from '../../shared';
import { FOUNTAIN, SQUARE } from '../sim/world';
import type { Circle } from './storm';
import { ISLAND } from './island';
import type { Crossing, Grounds } from './venues';

/**
 * The airship that takes fighters to the arena. It is moored at the island, where people can see it from the beach. Before a
 * battle it comes over the town square and lets its ropes down, carries everybody across, and goes back to its mast.
 * Where it is follows from its last leg and the time alone, so the pictures and the cameras can plan ahead.
 */

/** Where the hatch at the bottom of the gondola is, and which way the nose points. */
export interface Berth extends Vec3 { yaw: number }
export interface Leg {
  from: Berth; to: Berth;
  /** Game times. */
  at: number; until: number;
  /** Metres per second at the start and at the end, where it doesn't come from a standstill or to one. */
  begins?: number; ends?: number;
  /** It keeps its height and its course. */
  level?: boolean;
}

/** Seconds before the start that it casts off, and that it takes to the square. */
export const COMES = { before: 25, takes: 21 };
/** Off the north shore, with its nose at the mast. */
export const MOORED: Berth = { x: ISLAND.x, y: 20, z: 222, yaw: 0 };
/** From the hatch to the tip of the nose, and how much higher that is. */
export const NOSE = { ahead: 23, up: 10 };
export const MAST = { x: MOORED.x, z: MOORED.z + NOSE.ahead + 1.2 };
/** Over the monument, nose to the hills. */
export const OVER_SQUARE: Berth = { x: FOUNTAIN.x, y: SQUARE.y + 40, z: FOUNTAIN.z, yaw: Math.PI };
/** How high above the ground people jump. The colosseum and its giants stay well below that. */
export const JUMP = 64;
/** How much higher it goes on the way than a straight line would. */
const CLIMB = 21;
export const overField = ({ x, z }: Circle, ground: Pick<Grounds, 'heightAt'>): Berth => ({ x, y: ground.heightAt(x, z) + JUMP, z, yaw: 0 });

export const AT_REST: Leg = { from: MOORED, to: MOORED, at: 0, until: 0 };

const ease = (u: number) => { const k = Math.min(1, Math.max(0, u)); return k * k * (3 - 2 * k); };
const turned = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

/** The straight line over a field, coming from the town: both ends, and where on it somebody would jump out for a place. */
export function crossingOf({ x, z, r }: Circle, { height, seconds }: Pick<Crossing, 'height' | 'seconds'>) {
  const yaw = Math.atan2(x - OVER_SQUARE.x, z - OVER_SQUARE.z) + 0.3, half = r * 0.92, sin = Math.sin(yaw), cos = Math.cos(yaw);
  const at = (share: number): Berth => { const d = (share * 2 - 1) * half; return { x: x + sin * d, y: height, z: z + cos * d, yaw }; };
  const share = (p: { x: number; z: number }) => Math.min(1, Math.max(0, (((p.x - x) * sin + (p.z - z) * cos) / half + 1) / 2));
  return { from: at(0), to: at(1), at, share, speed: (half * 2) / seconds };
}

export function airshipAt({ from, to, at, until, begins = 0, ends = 0, level }: Leg, time: number): Berth {
  if (time >= until) return to;
  const u = Math.max(0, (time - at) / (until - at));
  const dx = to.x - from.x, dz = to.z - from.z, course = Math.atan2(dx, dz), far = Math.hypot(dx, dz) || 1;
  // The speed at both ends, as a share of the whole way in the whole time.
  const m0 = (begins * (until - at)) / far, m1 = (ends * (until - at)) / far;
  const k = ease(u) + m0 * u * (1 - u) ** 2 - m1 * u * u * (1 - u);
  if (level) return { x: from.x + dx * k, y: to.y, z: from.z + dz * k, yaw: to.yaw };
  return {
    x: from.x + dx * k, z: from.z + dz * k,
    y: from.y + (to.y - from.y) * k + Math.sin(Math.PI * k) * CLIMB,
    // Nose first on the way, and round again before it stops.
    yaw: turned(turned(from.yaw, course, ease(u / 0.3)), to.yaw, ease((u - 0.72) / 0.28)),
  };
}

/** Ropes hang down a little inwards, because more people stand in the square than fit under the gondola. */
const TOGETHER = 0.3;
/** Where somebody is who has been pulled up this share of the way from the place where they stood. */
export function onRope(ship: Berth, from: Vec3, share: number): Vec3 {
  const k = 1 - (1 - TOGETHER) * share;
  return { x: ship.x + (from.x - ship.x) * k, y: from.y + (ship.y - from.y) * share, z: ship.z + (from.z - ship.z) * k };
}
/** The two ends of the rope that somebody hangs on, from where they are now. */
export function ropeOf(ship: Berth, p: Vec3, ground: number): { top: Vec3; foot: Vec3 } {
  const share = Math.min(0.99, Math.max(0, (p.y - ground) / (ship.y - ground))), k = 1 - (1 - TOGETHER) * share;
  const foot = { x: ship.x + (p.x - ship.x) / k, y: ground, z: ship.z + (p.z - ship.z) / k };
  return { foot, top: onRope(ship, foot, 1) };
}
