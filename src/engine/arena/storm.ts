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

/** How a storm goes on. */
export interface Pace {
  /** How large each circle is compared with the one before. On a large field the first ones shrink faster, or its battles would never end. */
  shrink: number;
  shrinkLarge: number;
  /** Metres per second that its edge may move at most, a little slower than people run. */
  fastest: number;
  /** How long it waits before each time it closes in. The last one repeats. */
  waits: readonly number[];
  /** The first wait, where it depends on how large the field is. */
  opening?: (from: Circle) => number;
  /** Where it ends, or anywhere. Asked every time, and only the last circles get all the way there. */
  ends?: (random: Rng) => { x: number; z: number };
  /** On land with cliffs: how good a circle would be. The best of a few is taken. */
  suits?: (circle: Circle) => number;
  /** Health lost for each second outside in the first round, and how much more in every round after it. */
  hurts: readonly [number, number];
}
export const PACE: Pace = { shrink: 0.6, shrinkLarge: 0.48, fastest: 2.7, waits: [26, 18, 15, 13, 11], hurts: [5, 3] };
const LARGE = 70;
const SMALLEST = 4.5;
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

/** The next move, starting from where the storm stands now. In the end there is no safe place left. */
export function nextStorm(r: Rng, from: Circle, time: number, round: number, pace: Pace = PACE): Storm {
  const radius = from.r > SMALLEST ? from.r * (from.r > LARGE ? pace.shrinkLarge : pace.shrink) : 0;
  const end = pace.ends?.(r), room = from.r - radius;
  let a = end ? Math.atan2(end.x - from.x, end.z - from.z) : r() * Math.PI * 2;
  let d = end ? Math.min(room, Math.hypot(end.x - from.x, end.z - from.z)) : between(r, 0.2, 0.9) * room * (radius ? 1 : 0);
  if (pace.suits && radius) {
    const like = () => pace.suits!({ x: from.x + Math.sin(a) * d, z: from.z + Math.cos(a) * d, r: radius });
    d = Math.min(d, 0.4 * room);
    let best = [a, d], score = like();
    for (let k = 0; k < 14; k++) {
      a = r() * Math.PI * 2;
      d = between(r, 0, 0.4) * room;
      const now = like();
      if (now > score) { best = [a, d]; score = now; }
    }
    [a, d] = best;
  }
  const closesAt = time + ((round === 0 && pace.opening?.(from)) || pace.waits[Math.min(round, pace.waits.length - 1)]);
  return { from, to: { x: from.x + Math.sin(a) * d, z: from.z + Math.cos(a) * d, r: radius }, closesAt, closedAt: closesAt + Math.max(CLOSING_TAKES, (from.r - radius + d) / pace.fastest) };
}

/** Health lost for each second outside. */
export const stormHurts = (round: number, { hurts }: Pace) => hurts[0] + round * hurts[1];
