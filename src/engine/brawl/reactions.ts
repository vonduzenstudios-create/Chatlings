import type { Temperament } from '../../shared';
import { between, pickWeighted, type Rng } from '../sim/rng';

/** What a bystander does about a fight: it depends on what they are like, and on who is in it. */
export type Reaction = 'film' | 'egg-on' | 'sob' | 'watch' | 'flee';

/** How far someone's mood on the day can take them away from their nature. */
const WHIM = 38;

export function reactionOf(t: Temperament, knowsThem: boolean, r: Rng): Reaction {
  const whim = () => between(r, -WHIM, WHIM);
  // Nobody runs away from a fight that a friend is in.
  const friend = knowsThem ? 45 : 0;
  const pulls: [Reaction, number][] = [
    ['film', 32 + t.sociable * 0.6 - t.kind * 0.15 + whim()],
    ['egg-on', 10 + t.bold * 0.6 - t.kind * 0.45 + friend + whim()],
    ['sob', -14 + t.kind * 0.75 - t.bold * 0.35 + friend / 2 + whim()],
    ['watch', 2 + t.patient * 0.35 - t.sociable * 0.2 + whim()],
    ['flee', -4 - t.bold * 0.95 - friend + whim()],
  ];
  return pulls.reduce((a, b) => (b[1] > a[1] ? b : a))[0];
}

/** What people fall out over. Reads on from "are arguing about". */
export const ROWS = ['a boat', 'a hat', 'whose turn it is', 'the price of trout', 'a borrowed ladder', 'nothing in particular', 'the last bun'];
export const rowOver = (r: Rng) => pickWeighted(r, ROWS.map((row) => [row, 1] as const));
