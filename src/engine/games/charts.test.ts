import { describe, expect, it } from 'vitest';
import type { Character } from '../sim/character';
import { raceOf, ringOf } from './game';

const people = (n: number) => Array.from({ length: n }, (_, id) => ({ id, name: `P${id}`, userId: id % 2 ? `v${id}` : null }) as Character);

describe('the graphs for the events panel', () => {
  it('name the last few, but not before anybody is out', () => {
    expect(ringOf(people(3), 3, 'players')).toMatchObject({ left: 3, of: 3, names: [] });
    expect(ringOf(people(4), 90, 'still in')).toMatchObject({ names: [] });
    expect(ringOf(people(2), 90, 'still in')).toMatchObject({ names: [{ name: 'P0', player: false }, { name: 'P1', player: true }] });
  });

  it.each([1, 5, 60, 1000])('show a race of %i with the first three in front', (n) => {
    const order = people(n).map((c, i) => ({ c, place: i ? null : 1, s: 1 - i / n }));
    const chart = raceOf(order, (r) => r.s - 0.1);
    if (chart.kind !== 'race') throw new Error();
    expect(chart.front.map((f) => f.name)).toEqual(['P0', 'P1', 'P2'].slice(0, n));
    expect(chart.dots[0][0]).toBe(1);
    expect(chart.dots.length).toBeLessThanOrEqual(153);
    expect(chart.dots.length).toBeGreaterThanOrEqual(Math.min(n, 100));
    expect(chart.dots.every(([far, across]) => far >= 0 && far <= 1 && across >= 0 && across <= 1)).toBe(true);
    // Whoever is overtaken stays on their own side of the track.
    const turned = raceOf([...order].reverse(), (r) => r.s);
    if (turned.kind === 'race' && n === 5) expect(turned.dots.map((d) => d[1]).sort()).toEqual(chart.dots.map((d) => d[1]).sort());
  });
});
