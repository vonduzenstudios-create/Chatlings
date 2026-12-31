import { expect, it } from 'vitest';
import type { PlaceId } from '../../shared';
import { KITCHEN } from '../games/cookoff/kitchen';
import { CROWN } from './crown';
import { HILL } from './cheeseHill';
import { byHill } from './cheeseHill';
import { PLOTS } from './plots';
import { PIT } from './titansPit';
import { CANYON } from '../canyon/land';
import { STADIUM } from '../run/stadium';
import { ISLAND } from '../arena/island';
import { ROYALE } from '../arena/royale/land';

/** Where the big events are held, and how far each reaches from its middle. */
const VENUES: Record<string, { x: number; z: number }> = {
  square: { x: 0, z: 8 }, stadium: STADIUM, colosseum: ISLAND, royale: ROYALE, kitchen: KITCHEN, crown: CROWN, cheese: byHill(HILL.finish / 2, 0), pit: PIT, canyon: CANYON,
  ...Object.fromEntries((['gauntlet', 'crowfield', 'splatter', 'green', 'deepend', 'bullring', 'whalebay'] satisfies PlaceId[]).map((id) => [id, PLOTS[id]])),
};
/** These two belong to the town, and the pit is scenery beside nothing at all. */
const IN_TOWN = new Set(['square', 'stadium', 'bullring']);

it('never puts two places for events next to each other', () => {
  const all = Object.entries(VENUES), gaps: string[] = [];
  for (const [i, [a, p]] of all.entries()) for (const [b, q] of all.slice(i + 1)) {
    if (IN_TOWN.has(a) && IN_TOWN.has(b)) continue;
    const far = Math.hypot(p.x - q.x, p.z - q.z);
    if (far < 250) gaps.push(`${a} and ${b} are only ${far.toFixed()} m apart`);
  }
  expect(gaps).toEqual([]);
});
