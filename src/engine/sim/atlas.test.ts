import { expect, it } from 'vitest';
import type { PlaceId } from '../../shared';
import { KITCHEN } from '../games/cookoff/kitchen';
import { CROWN } from './crown';
import { byHill, HILL } from './cheeseHill';
import { PLOTS } from './plots';
import { PIT } from './titansPit';
import { CANYON } from '../canyon/land';
import { STADIUM } from '../run/stadium';
import { ISLAND } from '../arena/island';
import { ROYALE } from '../arena/royale/land';
import { fromLine } from './curve';
import { makeWorld } from './world';

/** Where the big events are held, and how far each reaches from its middle. */
const VENUES: Record<string, { x: number; z: number }> = {
  square: { x: 0, z: 8 }, stadium: STADIUM, colosseum: ISLAND, royale: ROYALE, kitchen: KITCHEN, crown: CROWN, cheese: byHill(HILL.finish / 2, 0), pit: PIT, canyon: CANYON,
  ...Object.fromEntries((['gauntlet', 'crowfield', 'splatter', 'green', 'deepend', 'bullring', 'whalebay'] satisfies PlaceId[]).map((id) => [id, PLOTS[id]])),
};
/** These belong to the town. They only have to be far from everything else. */
const IN_TOWN = new Set(['square', 'stadium', 'bullring']);
/** How far apart in metres: out in the country, and between the town and the Colosseum on its island in the bay in front of it. */
const APART = 900, BAY = 450;

it('never puts two places for events next to each other', () => {
  const all = Object.entries(VENUES), gaps: string[] = [];
  for (const [i, [a, p]] of all.entries()) for (const [b, q] of all.slice(i + 1)) {
    if (IN_TOWN.has(a) && IN_TOWN.has(b)) continue;
    const far = Math.hypot(p.x - q.x, p.z - q.z);
    if (far < (a === 'colosseum' && IN_TOWN.has(b) || b === 'colosseum' && IN_TOWN.has(a) ? BAY : APART)) gaps.push(`${a} and ${b} are only ${far.toFixed()} m apart`);
  }
  expect(gaps).toEqual([]);
});

it('puts no tree, rock, fence or house in the middle of a path or road', () => {
  const { placements, tracks } = makeWorld(), inTheWay: string[] = [];
  const trees = placements.filter((p) => /^(tree_|rock$|fence$|standing_stone$|house_|cottage$|log_cabin$|adobe_house$|stilt_house$|barn$)/.test(p.model));
  // Garden paths and what people trod to the landmarks are narrower.
  for (const { points, width } of tracks) if (width > 2) for (let i = 1; i < points.length; i++) for (const t of trees) {
    if (Math.abs(points[i].x - t.x) + Math.abs(points[i].z - t.z) < 60 && fromLine(t, points[i - 1], points[i]) < (t.model.startsWith('tree_') ? 1 : /house|cottage|cabin|barn/.test(t.model) ? 2.5 : 0.75)) inTheWay.push(`${t.model} at ${t.x.toFixed()}, ${t.z.toFixed()}`);
  }
  expect(inTheWay).toEqual([]);
});
