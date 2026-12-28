import { between, type Rng } from '../sim/rng';

/** The storm that keeps a battle short: a circle that waits, closes in on a smaller one, and waits again. */

export interface Circle { x: number; z: number; r: number }
export interface Storm {
  from: Circle;
  /** Where it will have closed to. Always inside `from`. */
  to: Circle;
  /** Game times that it starts and stops closing in. */
  closesAt: number;
  closedAt: number;
}

const SHRINK = 0.6;
/** On a large island the first circles shrink faster, or its battles would never end. */
const LARGE = 70;
const SHRINK_LARGE = 0.48;
const SMALLEST = 4.5;
const CLOSING_TAKES = 11;
/** Metres per second that its edge may move at most, a little slower than people run. */
const FASTEST = 2.7;
/** How long it waits before each time it closes in. The last one repeats. */
const WAITS = [26, 18, 15, 13, 11];

export function circleAt(s: Storm, time: number): Circle {
  const k = Math.min(1, Math.max(0, (time - s.closesAt) / (s.closedAt - s.closesAt)));
  return { x: s.from.x + (s.to.x - s.from.x) * k, z: s.from.z + (s.to.z - s.from.z) * k, r: s.from.r + (s.to.r - s.from.r) * k };
}

/** The next move, starting from where the storm stands now. In the end there is no safe place left. */
export function nextStorm(r: Rng, from: Circle, time: number, round: number): Storm {
  const radius = from.r > SMALLEST ? from.r * (from.r > LARGE ? SHRINK_LARGE : SHRINK) : 0;
  const a = r() * Math.PI * 2, d = between(r, 0.2, 0.9) * (from.r - radius) * (radius ? 1 : 0);
  const closesAt = time + WAITS[Math.min(round, WAITS.length - 1)];
  return { from, to: { x: from.x + Math.sin(a) * d, z: from.z + Math.cos(a) * d, r: radius }, closesAt, closedAt: closesAt + Math.max(CLOSING_TAKES, (from.r - radius + d) / FASTEST) };
}

/** Health lost for each second outside, more every round. */
export const stormHurts = (round: number) => 5 + round * 3;
