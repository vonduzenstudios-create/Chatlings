import type { Rng } from '../sim/rng';

/** The storm that keeps a battle short: a circle that waits, closes in on a smaller one, and waits again. */

export interface Circle { x: number; z: number; r: number }
export interface Storm {
  from: Circle;
  /** Where it will have closed to. Always inside `from`. */
  to: Circle;
  /** Game times that it starts and stops closing in. */
  closesAt: number;
  closedAt: number;
  /** Where it closes in on. */
  heart: { x: number; z: number };
}

/** How a storm goes on. */
export interface Pace {
  /** How large each circle is compared with the one before. On a large field the first ones shrink faster, or its battles would never end. */
  shrink: number;
  shrinkLarge: number;
  /** Metres per second that its edge may move at most, slower than people run. It is faster while it is still very large, or the largest battles would never end. */
  fastest: number;
  fastestLarge: number;
  /** How long it waits before each time it closes in. The last one repeats. */
  waits: readonly number[];
  /** Where it stands while people come down, if that is further out than the field. It then sweeps in to the edge of the field at once, over land with nobody on it. */
  begins?: Circle;
  /** Where a battle on this field ends. Asked once per battle. */
  heart: (random: Rng, field: Circle) => { x: number; z: number };
  /** The last ring: how large it is, and for how many seconds it stands still so that people fight it out in there. After that it closes for good. */
  ring: { r: number; stands: number };
  /** Health lost for each second outside in the first round, and how much more in every round after it. */
  hurts: readonly [number, number];
}
const LARGE = 70, VERY_LARGE = 300;
const CLOSING_TAKES = 11;

export function circleAt(s: Storm, time: number): Circle {
  const k = Math.min(1, Math.max(0, (time - s.closesAt) / (s.closedAt - s.closesAt)));
  return { x: s.from.x + (s.to.x - s.from.x) * k, z: s.from.z + (s.to.z - s.from.z) * k, r: s.from.r + (s.to.r - s.from.r) * k };
}

/** When its edge gets to a place that it is going to swallow. */
export function reachesAt(s: Storm, at: { x: number; z: number }): number {
  const steps = 12;
  for (let k = 1; k <= steps; k++) {
    const time = s.closesAt + ((s.closedAt - s.closesAt) * k) / steps, c = circleAt(s, time);
    if (Math.hypot(at.x - c.x, at.z - c.z) > c.r) return time - (s.closedAt - s.closesAt) / steps;
  }
  return s.closedAt;
}

/** Is this the last ring, where nobody has anywhere left to go? */
export const isRing = (c: Circle, { ring }: Pace) => c.r <= ring.r;

/** How large the next circle is. The last but one goes straight to the ring when it would be nearly as small. */
function nextRadius({ r }: Circle, { ring, shrink, shrinkLarge }: Pace): number {
  const next = r * (r > LARGE ? shrinkLarge : shrink);
  return r <= ring.r ? 0 : next < ring.r * 1.3 ? ring.r : next;
}

/** The next move, starting from where the storm stands now: as near to the heart as a circle inside this one can be. In the end there is no safe place left. */
export function nextStorm(from: Circle, heart: Storm['heart'], time: number, round: number, pace: Pace): Storm {
  const r = nextRadius(from, pace), far = Math.hypot(heart.x - from.x, heart.z - from.z), d = Math.min(from.r - r, far), k = far ? d / far : 0;
  const closesAt = time + (isRing(from, pace) ? pace.ring.stands : pace.waits[Math.min(round, pace.waits.length - 1)]);
  return { from, to: { x: from.x + (heart.x - from.x) * k, z: from.z + (heart.z - from.z) * k, r }, closesAt, closedAt: closesAt + Math.max(CLOSING_TAKES, (from.r - r + d) / (from.r > VERY_LARGE ? pace.fastestLarge : pace.fastest)), heart };
}

/** The first sweep: metres per second, seconds at most, and how much further out than the field it has to begin to be worth one. */
const SWEEP = { speed: 20, takes: 14, from: 25 };

/** How a battle on this field begins. The sweep comes before the first round, so it is round -1. */
export function firstStorm(r: Rng, field: Circle, time: number, pace: Pace): { storm: Storm; round: number } {
  const heart = pace.heart(r, field), { begins } = pace, edge = { ...field, r: field.r + 5 };
  if (!begins || begins.r < edge.r + SWEEP.from) return { storm: nextStorm(edge, heart, time, 0, pace), round: 0 };
  const way = begins.r - edge.r + Math.hypot(begins.x - field.x, begins.z - field.z);
  return { storm: { from: { ...begins, r: begins.r + 5 }, to: edge, closesAt: time, closedAt: time + Math.min(SWEEP.takes, way / SWEEP.speed), heart }, round: -1 };
}

/** Health lost for each second outside. */
export const stormHurts = (round: number, { hurts }: Pace) => hurts[0] + Math.max(0, round) * hurts[1];
